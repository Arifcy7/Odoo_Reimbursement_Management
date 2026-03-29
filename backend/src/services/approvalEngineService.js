const { EventEmitter } = require('events');

class ApprovalEngineError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function normalizeAction(action) {
  return String(action || '').toUpperCase();
}

function calculateProgress(approvals) {
  const total = approvals.length;
  const approved = approvals.filter((item) => item.status === 'APPROVED').length;
  return {
    approvedCount: approved,
    totalCount: total,
    percentage: total ? Number(((approved / total) * 100).toFixed(2)) : 0,
  };
}

class ApprovalEngineService {
  constructor(prisma, eventBus = new EventEmitter()) {
    this.prisma = prisma;
    this.eventBus = eventBus;
  }

  async logAudit(payload) {
    await this.prisma.auditLog.create({
      data: {
        entityType: payload.entityType,
        entityId: payload.entityId,
        action: payload.action,
        performedBy: payload.performedBy || null,
        metadata: payload.metadata || null,
      },
    });
  }

  async matchRuleForExpense(companyId, category, convertedAmount) {
    const whereAmount = {
      AND: [
        {
          OR: [{ minAmount: null }, { minAmount: { lte: convertedAmount } }],
        },
        {
          OR: [{ maxAmount: null }, { maxAmount: { gte: convertedAmount } }],
        },
      ],
    };

    const categoryRule = await this.prisma.approvalRule.findFirst({
      where: {
        companyId,
        category,
        ...whereAmount,
      },
      include: {
        approvers: { orderBy: { stepOrder: 'asc' } },
        conditionalApprovers: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    if (categoryRule) {
      return {
        rule: categoryRule,
        reason: 'Category-specific rule matched and amount within thresholds.',
      };
    }

    const genericRule = await this.prisma.approvalRule.findFirst({
      where: {
        companyId,
        category: null,
        ...whereAmount,
      },
      include: {
        approvers: { orderBy: { stepOrder: 'asc' } },
        conditionalApprovers: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    if (genericRule) {
      return {
        rule: genericRule,
        reason: 'Generic fallback rule matched and amount within thresholds.',
      };
    }

    return {
      rule: null,
      reason: 'No matching approval rule found. Fallback auto-approval policy applied.',
    };
  }

  async createApprovalChain(expenseId, context = {}) {
    const actorUserId = context.actorUserId || null;

    const expense = await this.prisma.expense.findUnique({
      where: { id: expenseId },
      include: { employee: true },
    });

    if (!expense) {
      throw new ApprovalEngineError(404, 'Expense not found');
    }

    const ruleSelection = await this.matchRuleForExpense(
      expense.companyId,
      expense.category,
      expense.convertedAmount
    );
    const rule = ruleSelection.rule;

    await this.prisma.expense.update({
      where: { id: expense.id },
      data: {
        approvalRuleId: rule?.id || null,
      },
    });

    await this.logAudit({
      entityType: 'expense',
      entityId: expense.id,
      action: 'RULE_APPLIED',
      performedBy: actorUserId,
      metadata: {
        rule_id: rule?.id || null,
        reason: ruleSelection.reason,
        strategy: rule?.strategy || null,
        category: expense.category,
        converted_amount: expense.convertedAmount,
        min_amount: rule?.minAmount ?? null,
        max_amount: rule?.maxAmount ?? null,
        manager_inclusion: Boolean(rule?.isManagerApprover),
      },
    });

    const candidateChain = [];

    if (rule?.isManagerApprover && expense.employee.managerId) {
      candidateChain.push({
        approverId: expense.employee.managerId,
        stepOrder: 1,
        isRequired: true,
      });
    }

    const offset = candidateChain.length;
    for (const approver of rule?.approvers || []) {
      candidateChain.push({
        approverId: approver.approverId,
        stepOrder: approver.stepOrder + offset,
        isRequired: approver.isRequired,
      });
    }

    const deduplicated = [];
    const seenApprovers = new Set();
    for (const row of candidateChain) {
      if (!row.approverId || row.approverId === expense.employeeId) {
        continue;
      }

      if (seenApprovers.has(row.approverId)) {
        continue;
      }

      seenApprovers.add(row.approverId);
      deduplicated.push({
        approverId: row.approverId,
        stepOrder: row.stepOrder,
        isRequired: row.isRequired,
      });
    }

    if (!deduplicated.length) {
      await this.prisma.expense.update({
        where: { id: expense.id },
        data: {
          status: 'APPROVED',
          finalizedAt: new Date(),
          currentStepOrder: null,
        },
      });

      await this.logAudit({
        entityType: 'expense',
        entityId: expense.id,
        action: 'AUTO_APPROVED',
        performedBy: actorUserId,
        metadata: {
          reason: ruleSelection.reason,
        },
      });

      return {
        expenseId: expense.id,
        status: 'APPROVED',
        currentStep: null,
        chainCount: 0,
        ruleSelection: {
          rule_id: rule?.id || null,
          reason: ruleSelection.reason,
        },
      };
    }

    const firstStep = Math.min(...deduplicated.map((item) => item.stepOrder));

    await this.prisma.$transaction([
      this.prisma.expenseApproval.createMany({
        data: deduplicated.map((item) => ({
          expenseId: expense.id,
          approverId: item.approverId,
          stepOrder: item.stepOrder,
          isRequired: item.isRequired,
          isCurrent: item.stepOrder === firstStep,
        })),
        skipDuplicates: true,
      }),
      this.prisma.expense.update({
        where: { id: expense.id },
        data: {
          currentStepOrder: firstStep,
          status: 'PENDING',
        },
      }),
    ]);

    await this.logAudit({
      entityType: 'expense',
      entityId: expense.id,
      action: 'CHAIN_CREATED',
      performedBy: actorUserId,
      metadata: {
        first_step: firstStep,
        chain_count: deduplicated.length,
        rule_id: rule?.id || null,
      },
    });

    const result = {
      expenseId: expense.id,
      status: 'PENDING',
      currentStep: firstStep,
      chainCount: deduplicated.length,
      ruleSelection: {
        rule_id: rule?.id || null,
        reason: ruleSelection.reason,
      },
    };

    this.eventBus.emit('expense_created', {
      expenseId: result.expenseId,
      status: result.status,
      currentStep: result.currentStep,
      chainCount: result.chainCount,
      ruleSelection: result.ruleSelection,
    });

    return result;
  }

  evaluateFinalState(expenseWithRule, approvals, actorId) {
    const rule = expenseWithRule.approvalRule;
    const conditionalApprovers = rule?.conditionalApprovers || [];
    const progress = calculateProgress(approvals);

    const specificApproverTriggered =
      ['SPECIFIC_APPROVER', 'HYBRID'].includes(rule?.strategy) &&
      conditionalApprovers.some(
        (item) => item.type === 'SPECIFIC_APPROVER' && item.approverId === actorId
      );

    if (specificApproverTriggered) {
      return {
        finalStatus: 'APPROVED',
        reason: 'Specific approver override triggered',
      };
    }

    let threshold = null;
    if (rule?.strategy === 'PERCENTAGE' || rule?.strategy === 'HYBRID') {
      threshold = rule.minApprovalPercentage ?? null;
    }

    if (threshold == null) {
      const conditional = conditionalApprovers.find(
        (item) => item.type === 'PERCENTAGE' && item.thresholdPercent != null
      );
      threshold = conditional?.thresholdPercent ?? null;
    }

    if (threshold != null && progress.percentage >= Number(threshold)) {
      return {
        finalStatus: 'APPROVED',
        reason: 'Approval percentage threshold reached',
      };
    }

    return {
      finalStatus: null,
      reason: null,
    };
  }

  async processApprovalAction(expenseId, userId, action, context = {}) {
    const normalizedAction = normalizeAction(action);
    const comment = context.comment ? String(context.comment).trim() : null;
    const companyId = context.companyId;

    if (!['APPROVE', 'REJECT'].includes(normalizedAction)) {
      throw new ApprovalEngineError(400, 'action must be APPROVE or REJECT');
    }

    const expense = await this.prisma.expense.findUnique({
      where: { id: expenseId },
      include: {
        approvalRule: {
          include: { conditionalApprovers: true },
        },
        approvals: {
          orderBy: [{ stepOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!expense || (companyId && expense.companyId !== companyId)) {
      throw new ApprovalEngineError(404, 'Expense not found');
    }

    if (expense.status !== 'PENDING') {
      throw new ApprovalEngineError(409, `Expense is already ${expense.status}`);
    }

    const pendingApproval = expense.approvals.find(
      (item) => item.approverId === userId && item.status === 'PENDING'
    );

    if (!pendingApproval) {
      throw new ApprovalEngineError(404, 'No pending approval found for this expense');
    }

    if (!pendingApproval.isCurrent) {
      throw new ApprovalEngineError(409, `Approval step ${pendingApproval.stepOrder} is not active yet`);
    }

    const decisionStatus = normalizedAction === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    const updated = await this.prisma.expenseApproval.updateMany({
      where: {
        id: pendingApproval.id,
        approverId: userId,
        status: 'PENDING',
        isCurrent: true,
      },
      data: {
        status: decisionStatus,
        comment,
        actedAt: new Date(),
        isCurrent: false,
      },
    });

    if (updated.count !== 1) {
      throw new ApprovalEngineError(409, 'Approval action already processed');
    }

    const approvalsAfterAction = await this.prisma.expenseApproval.findMany({
      where: { expenseId },
      orderBy: [{ stepOrder: 'asc' }, { createdAt: 'asc' }],
    });

    if (normalizedAction === 'REJECT') {
      await this.prisma.$transaction([
        this.prisma.expense.update({
          where: { id: expenseId },
          data: {
            status: 'REJECTED',
            finalizedAt: new Date(),
            currentStepOrder: null,
          },
        }),
        this.prisma.expenseApproval.updateMany({
          where: {
            expenseId,
            status: 'PENDING',
          },
          data: {
            status: 'SKIPPED',
            isCurrent: false,
            actedAt: new Date(),
          },
        }),
      ]);

      await this.logAudit({
        entityType: 'approval',
        entityId: pendingApproval.id,
        action: 'REJECTED',
        performedBy: userId,
        metadata: {
          expense_id: expenseId,
          step_order: pendingApproval.stepOrder,
          comment,
        },
      });

      await this.logAudit({
        entityType: 'expense',
        entityId: expenseId,
        action: 'STATUS_CHANGED',
        performedBy: userId,
        metadata: {
          status: 'REJECTED',
          reason: 'Rejected by approver',
        },
      });

      const rejectResult = {
        status: 'REJECTED',
        nextStep: null,
        reason: 'Rejected by approver',
      };

      this.eventBus.emit('approval_completed', {
        expenseId,
        userId,
        action: normalizedAction,
        status: rejectResult.status,
        nextStep: rejectResult.nextStep,
        reason: rejectResult.reason,
      });

      return rejectResult;
    }

    await this.logAudit({
      entityType: 'approval',
      entityId: pendingApproval.id,
      action: 'APPROVED',
      performedBy: userId,
      metadata: {
        expense_id: expenseId,
        step_order: pendingApproval.stepOrder,
        comment,
      },
    });

    const finalState = this.evaluateFinalState(expense, approvalsAfterAction, userId);
    if (finalState.finalStatus) {
      await this.prisma.$transaction([
        this.prisma.expense.update({
          where: { id: expenseId },
          data: {
            status: finalState.finalStatus,
            finalizedAt: new Date(),
            currentStepOrder: null,
          },
        }),
        this.prisma.expenseApproval.updateMany({
          where: {
            expenseId,
            status: 'PENDING',
          },
          data: {
            status: 'SKIPPED',
            isCurrent: false,
            actedAt: new Date(),
          },
        }),
      ]);

      await this.logAudit({
        entityType: 'expense',
        entityId: expenseId,
        action: 'STATUS_CHANGED',
        performedBy: userId,
        metadata: {
          status: finalState.finalStatus,
          reason: finalState.reason,
        },
      });

      const finalResult = {
        status: finalState.finalStatus,
        nextStep: null,
        reason: finalState.reason,
      };

      this.eventBus.emit('approval_completed', {
        expenseId,
        userId,
        action: normalizedAction,
        status: finalResult.status,
        nextStep: finalResult.nextStep,
        reason: finalResult.reason,
      });

      return finalResult;
    }

    const currentStep = pendingApproval.stepOrder;
    const currentStepApprovals = approvalsAfterAction.filter((item) => item.stepOrder === currentStep);
    const requiredApprovals = currentStepApprovals.filter((item) => item.isRequired);
    const requiredPending = requiredApprovals.filter((item) => item.status === 'PENDING').length;
    const stepApproved = currentStepApprovals.some((item) => item.status === 'APPROVED');

    const isStepCompleted = requiredApprovals.length > 0 ? requiredPending === 0 : stepApproved;

    if (!isStepCompleted) {
      await this.prisma.expenseApproval.updateMany({
        where: {
          expenseId,
          stepOrder: currentStep,
          status: 'PENDING',
        },
        data: { isCurrent: true },
      });

      const pendingResult = {
        status: 'PENDING',
        nextStep: currentStep,
        reason: 'Waiting for other required approvers in current step',
      };

      this.eventBus.emit('approval_completed', {
        expenseId,
        userId,
        action: normalizedAction,
        status: pendingResult.status,
        nextStep: pendingResult.nextStep,
        reason: pendingResult.reason,
      });

      return pendingResult;
    }

    const nextPending = approvalsAfterAction
      .filter((item) => item.status === 'PENDING')
      .sort((a, b) => a.stepOrder - b.stepOrder)[0];

    if (!nextPending) {
      await this.prisma.$transaction([
        this.prisma.expense.update({
          where: { id: expenseId },
          data: {
            status: 'APPROVED',
            finalizedAt: new Date(),
            currentStepOrder: null,
          },
        }),
        this.prisma.expenseApproval.updateMany({
          where: {
            expenseId,
            status: 'PENDING',
          },
          data: {
            status: 'SKIPPED',
            isCurrent: false,
            actedAt: new Date(),
          },
        }),
      ]);

      await this.logAudit({
        entityType: 'expense',
        entityId: expenseId,
        action: 'STATUS_CHANGED',
        performedBy: userId,
        metadata: {
          status: 'APPROVED',
          reason: 'All approval steps completed',
        },
      });

      const approvedResult = {
        status: 'APPROVED',
        nextStep: null,
        reason: 'All approval steps completed',
      };

      this.eventBus.emit('approval_completed', {
        expenseId,
        userId,
        action: normalizedAction,
        status: approvedResult.status,
        nextStep: approvedResult.nextStep,
        reason: approvedResult.reason,
      });

      return approvedResult;
    }

    await this.prisma.$transaction([
      this.prisma.expenseApproval.updateMany({
        where: { expenseId },
        data: { isCurrent: false },
      }),
      this.prisma.expenseApproval.updateMany({
        where: {
          expenseId,
          stepOrder: nextPending.stepOrder,
          status: 'PENDING',
        },
        data: { isCurrent: true },
      }),
      this.prisma.expense.update({
        where: { id: expenseId },
        data: {
          currentStepOrder: nextPending.stepOrder,
          status: 'PENDING',
        },
      }),
    ]);

    const nextResult = {
      status: 'PENDING',
      nextStep: nextPending.stepOrder,
      reason: 'Moved to next approval step',
    };

    this.eventBus.emit('approval_completed', {
      expenseId,
      userId,
      action: normalizedAction,
      status: nextResult.status,
      nextStep: nextResult.nextStep,
      reason: nextResult.reason,
    });

    return nextResult;
  }
}

module.exports = {
  ApprovalEngineService,
  ApprovalEngineError,
};