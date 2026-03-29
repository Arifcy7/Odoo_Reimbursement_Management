const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

dotenv.config();

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-secret';
const COUNTRY_CURRENCY_API_URL =
  process.env.COUNTRY_CURRENCY_API_URL ||
  'https://restcountries.com/v3.1/all?fields=name,currencies';
const EXCHANGE_RATE_API_KEY = process.env.EXCHANGE_RATE_API_KEY || '';

const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadsDir));

function formatDate(dateInput) {
  return new Date(dateInput).toISOString().slice(0, 10);
}

async function getCurrencyFromCountry(country) {
  try {
    const response = await fetch(COUNTRY_CURRENCY_API_URL);

    if (!response.ok) {
      return 'USD';
    }

    const countries = await response.json();
    const normalized = country.trim().toLowerCase();

    const matchedCountry = countries.find((item) => {
      const commonName = item?.name?.common?.toLowerCase();
      const officialName = item?.name?.official?.toLowerCase();
      return commonName === normalized || officialName === normalized;
    });

    if (!matchedCountry?.currencies) {
      return 'USD';
    }

    const [currencyCode] = Object.keys(matchedCountry.currencies);
    return currencyCode || 'USD';
  } catch (error) {
    return 'USD';
  }
}

async function convertCurrency(amount, fromCurrency, toCurrency) {
  if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) {
    return amount;
  }

  if (!EXCHANGE_RATE_API_KEY) {
    return amount;
  }

  try {
    const endpoint = `https://v6.exchangerate-api.com/v6/${EXCHANGE_RATE_API_KEY}/latest/${fromCurrency}`;
    const response = await fetch(endpoint);

    if (!response.ok) {
      return amount;
    }

    const data = await response.json();
    const rate = data?.conversion_rates?.[toCurrency];

    if (!rate) {
      return amount;
    }

    return Number((amount * rate).toFixed(2));
  } catch (error) {
    return amount;
  }
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    req.auth = decoded;
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function requireAdmin(req, res, next) {
  if (req.auth?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Admin access required' });
  }

  return next();
}

async function getCompanyRule(companyId, category) {
  const rules = await prisma.approvalRule.findMany({
    where: {
      companyId,
      OR: [{ category }, { category: null }],
    },
    include: {
      approvers: { orderBy: { stepOrder: 'asc' } },
      conditionalApprovers: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  const exactRule = rules.find((rule) => rule.category === category);
  return exactRule || rules.find((rule) => rule.category === null) || null;
}

async function buildApprovalChain({ expenseId, employeeId, companyId, category }) {
  const employee = await prisma.user.findFirst({
    where: { id: employeeId, companyId },
    select: { id: true, managerId: true },
  });

  const rule = await getCompanyRule(companyId, category);
  const chain = [];

  if (rule?.isManagerApprover && employee?.managerId) {
    chain.push({
      approverId: employee.managerId,
      stepOrder: 1,
      isRequired: true,
    });
  }

  const stepOffset = chain.length;
  for (const approver of rule?.approvers || []) {
    chain.push({
      approverId: approver.approverId,
      stepOrder: approver.stepOrder + stepOffset,
      isRequired: approver.isRequired,
    });
  }

  let maxStep = chain.reduce((max, item) => Math.max(max, item.stepOrder), 0);
  for (const conditional of rule?.conditionalApprovers || []) {
    maxStep += 1;
    chain.push({
      approverId: conditional.approverId,
      stepOrder: maxStep,
      isRequired: true,
    });
  }

  const dedup = new Map();
  for (const row of chain) {
    if (!dedup.has(row.approverId)) {
      dedup.set(row.approverId, row);
    }
  }

  const approvals = [...dedup.values()].filter(
    (row) => row.approverId && row.approverId !== employeeId
  );

  if (approvals.length > 0) {
    await prisma.expenseApproval.createMany({
      data: approvals.map((row) => ({
        expenseId,
        approverId: row.approverId,
        stepOrder: row.stepOrder,
        isRequired: row.isRequired,
      })),
      skipDuplicates: true,
    });
  }

  return { approvalsCount: approvals.length, rule };
}

app.post('/auth/signup', async (req, res) => {
  try {
    const { name, email, password, country } = req.body;

    if (!name || !email || !password || !country) {
      return res.status(400).json({
        error: 'name, email, password and country are required',
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already exists' });
    }

    const currency = await getCurrencyFromCountry(country);
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: `${name}'s Company`,
          country,
          currency,
        },
      });

      const user = await tx.user.create({
        data: {
          name,
          email: email.toLowerCase().trim(),
          passwordHash,
          role: 'ADMIN',
          companyId: company.id,
        },
      });

      return { company, user };
    });

    const token = signToken({
      userId: result.user.id,
      role: result.user.role,
      companyId: result.company.id,
    });

    return res.status(201).json({
      token,
      user: {
        id: result.user.id,
        role: result.user.role,
        name: result.user.name,
      },
      company: {
        id: result.company.id,
        currency: result.company.currency,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to signup user' });
  }
});

app.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { company: true },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken({
      userId: user.id,
      role: user.role,
      companyId: user.companyId,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        role: user.role,
        name: user.name,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to login user' });
  }
});

app.post('/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'email is required' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      return res.json({ message: 'If the email exists, reset instructions were sent' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 1000 * 60 * 60);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken,
        resetTokenExpiry,
      },
    });

    const responseBody = {
      message: 'If the email exists, reset instructions were sent',
    };

    if (process.env.NODE_ENV !== 'production') {
      responseBody.devResetToken = resetToken;
    }

    return res.json(responseBody);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to process forgot password request' });
  }
});

app.get('/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { companyId: req.auth.companyId },
      select: {
        id: true,
        name: true,
        role: true,
        managerId: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json(
      users.map((user) => ({
        id: user.id,
        name: user.name,
        role: user.role,
        manager_id: user.managerId,
      }))
    );
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch users' });
  }
});

app.post('/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const { name, email, role, manager_id: managerId } = req.body;

    if (!name || !email || !role) {
      return res.status(400).json({ error: 'name, email and role are required' });
    }

    if (!['ADMIN', 'EMPLOYEE'].includes(role)) {
      return res.status(400).json({ error: 'role must be ADMIN or EMPLOYEE' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already exists' });
    }

    if (role !== 'ADMIN' && managerId) {
      const manager = await prisma.user.findFirst({
        where: {
          id: managerId,
          companyId: req.auth.companyId,
        },
      });

      if (!manager) {
        return res.status(400).json({ error: 'Invalid manager_id' });
      }
    }

    const passwordHash = await bcrypt.hash(
      process.env.DEFAULT_USER_PASSWORD || '123456',
      10
    );

    const finalManagerId = role === 'ADMIN' ? null : managerId || null;

    const createdUser = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        role,
        passwordHash,
        companyId: req.auth.companyId,
        managerId: finalManagerId,
      },
    });

    return res.status(201).json({
      id: createdUser.id,
      message: 'User created',
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create user' });
  }
});

app.patch('/users/:id/manager', authenticate, requireAdmin, async (req, res) => {
  try {
    const userId = req.params.id;
    const { manager_id: managerId } = req.body;

    if (!managerId) {
      return res.status(400).json({ error: 'manager_id is required' });
    }

    if (userId === managerId) {
      return res.status(400).json({ error: 'User cannot be their own manager' });
    }

    const [targetUser, managerUser] = await Promise.all([
      prisma.user.findFirst({
        where: { id: userId, companyId: req.auth.companyId },
      }),
      prisma.user.findFirst({
        where: { id: managerId, companyId: req.auth.companyId },
      }),
    ]);

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (targetUser.role === 'ADMIN') {
      return res.status(400).json({ error: 'Admin cannot have a manager' });
    }

    if (!managerUser) {
      return res.status(400).json({ error: 'Invalid manager_id' });
    }

    await prisma.user.update({
      where: { id: userId },
      data: { managerId },
    });

    return res.json({ message: 'Manager assigned' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to assign manager' });
  }
});

app.get('/expenses/my', authenticate, async (req, res) => {
  try {
    const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : undefined;

    const where = {
      employeeId: req.auth.userId,
      ...(statusFilter ? { status: statusFilter } : {}),
    };

    const expenses = await prisma.expense.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return res.json(
      expenses.map((expense) => ({
        id: expense.id,
        amount: expense.amount,
        category: expense.category,
        status: expense.status,
        date: formatDate(expense.expenseDate),
      }))
    );
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch your expenses' });
  }
});

app.post('/expenses', authenticate, async (req, res) => {
  try {
    const { amount, currency, category, description, date } = req.body;

    if (!amount || !currency || !category || !date) {
      return res.status(400).json({
        error: 'amount, currency, category and date are required',
      });
    }

    const user = await prisma.user.findFirst({
      where: { id: req.auth.userId, companyId: req.auth.companyId },
      include: { company: true },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const convertedAmount = await convertCurrency(
      Number(amount),
      String(currency).toUpperCase(),
      user.company.currency
    );

    const expense = await prisma.expense.create({
      data: {
        companyId: user.companyId,
        employeeId: user.id,
        amount: Number(amount),
        currency: String(currency).toUpperCase(),
        convertedAmount,
        category,
        description: description || null,
        expenseDate: new Date(date),
      },
    });

    const { approvalsCount } = await buildApprovalChain({
      expenseId: expense.id,
      employeeId: user.id,
      companyId: user.companyId,
      category,
    });

    let finalStatus = 'PENDING';
    if (approvalsCount === 0) {
      finalStatus = 'APPROVED';
      await prisma.expense.update({
        where: { id: expense.id },
        data: { status: 'APPROVED' },
      });
    }

    return res.status(201).json({
      expense_id: expense.id,
      status: finalStatus,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to submit expense' });
  }
});

app.post('/expenses/:id/receipt', authenticate, upload.single('file'), async (req, res) => {
  try {
    const expenseId = req.params.id;

    if (!req.file) {
      return res.status(400).json({ error: 'file is required' });
    }

    const expense = await prisma.expense.findFirst({
      where: {
        id: expenseId,
        companyId: req.auth.companyId,
      },
    });

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    if (expense.employeeId !== req.auth.userId && req.auth.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    const ocrData = {
      amount: Number((expense.amount * 0.9).toFixed(2)),
      date: formatDate(expense.expenseDate),
      merchant: req.file.originalname.split('.')[0] || 'Unknown Merchant',
    };

    await prisma.receipt.upsert({
      where: { expenseId },
      update: {
        fileUrl,
        ocrAmount: ocrData.amount,
        ocrDate: new Date(ocrData.date),
        ocrMerchant: ocrData.merchant,
      },
      create: {
        expenseId,
        fileUrl,
        ocrAmount: ocrData.amount,
        ocrDate: new Date(ocrData.date),
        ocrMerchant: ocrData.merchant,
      },
    });

    return res.json({ ocr_data: ocrData });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to upload receipt' });
  }
});

app.get('/expenses/:id', authenticate, async (req, res) => {
  try {
    const expense = await prisma.expense.findFirst({
      where: {
        id: req.params.id,
        companyId: req.auth.companyId,
      },
      include: {
        approvals: {
          include: { approver: true },
          orderBy: { stepOrder: 'asc' },
        },
      },
    });

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    const canView =
      req.auth.role === 'ADMIN' ||
      expense.employeeId === req.auth.userId ||
      expense.approvals.some((approval) => approval.approverId === req.auth.userId);

    if (!canView) {
      return res.status(403).json({ error: 'Access denied' });
    }

    return res.json({
      id: expense.id,
      amount: expense.amount,
      converted_amount: expense.convertedAmount,
      status: expense.status,
      approvals: expense.approvals.map((approval) => ({
        approver: approval.approver.name,
        status: approval.status,
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch expense detail' });
  }
});

app.get('/approvals/pending', authenticate, async (req, res) => {
  try {
    const pendingItems = await prisma.expenseApproval.findMany({
      where: {
        approverId: req.auth.userId,
        status: 'PENDING',
        expense: {
          companyId: req.auth.companyId,
          status: 'PENDING',
        },
      },
      include: {
        expense: {
          include: {
            employee: true,
          },
        },
      },
      orderBy: { stepOrder: 'asc' },
    });

    return res.json(
      pendingItems.map((item) => ({
        expense_id: item.expense.id,
        employee: item.expense.employee.name,
        amount: item.expense.convertedAmount,
        category: item.expense.category,
      }))
    );
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch pending approvals' });
  }
});

app.post('/approvals/:expenseId/action', authenticate, async (req, res) => {
  try {
    const expenseId = req.params.expenseId;
    const { action, comment } = req.body;

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ error: 'action must be APPROVE or REJECT' });
    }

    const pendingApproval = await prisma.expenseApproval.findFirst({
      where: {
        expenseId,
        approverId: req.auth.userId,
        status: 'PENDING',
      },
      include: {
        expense: true,
      },
    });

    if (!pendingApproval) {
      return res.status(404).json({ error: 'No pending approval found for this expense' });
    }

    const mappedStatus = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    await prisma.expenseApproval.update({
      where: { id: pendingApproval.id },
      data: {
        status: mappedStatus,
        comment: comment || null,
        actedAt: new Date(),
      },
    });

    if (action === 'REJECT') {
      await prisma.expense.update({
        where: { id: expenseId },
        data: { status: 'REJECTED' },
      });

      return res.json({
        status: 'REJECTED',
        next_step: null,
      });
    }

    const [allApprovals, expense] = await Promise.all([
      prisma.expenseApproval.findMany({ where: { expenseId } }),
      prisma.expense.findUnique({ where: { id: expenseId } }),
    ]);

    const pending = allApprovals.filter((item) => item.status === 'PENDING');

    if (pending.length > 0) {
      const nextStep = Math.min(...pending.map((item) => item.stepOrder));
      return res.json({
        status: 'PENDING',
        next_step: nextStep,
      });
    }

    const rule = await getCompanyRule(expense.companyId, expense.category);
    const approvedCount = allApprovals.filter((item) => item.status === 'APPROVED').length;
    const totalCount = allApprovals.length;

    let finalStatus = 'APPROVED';
    if (rule?.minApprovalPercentage && totalCount > 0) {
      const percentage = (approvedCount / totalCount) * 100;
      finalStatus = percentage >= rule.minApprovalPercentage ? 'APPROVED' : 'REJECTED';
    }

    await prisma.expense.update({
      where: { id: expenseId },
      data: { status: finalStatus },
    });

    return res.json({
      status: finalStatus,
      next_step: null,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to process approval action' });
  }
});

app.get('/rules', authenticate, requireAdmin, async (req, res) => {
  try {
    const rules = await prisma.approvalRule.findMany({
      where: { companyId: req.auth.companyId },
      select: {
        id: true,
        name: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json(rules);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch rules' });
  }
});

app.post('/rules', authenticate, requireAdmin, async (req, res) => {
  try {
    const {
      name,
      category,
      is_manager_approver: isManagerApprover,
      min_approval_percentage: minApprovalPercentage,
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    const rule = await prisma.approvalRule.create({
      data: {
        companyId: req.auth.companyId,
        name,
        category: category || null,
        isManagerApprover: Boolean(isManagerApprover),
        minApprovalPercentage:
          minApprovalPercentage == null ? null : Number(minApprovalPercentage),
      },
    });

    return res.status(201).json({ rule_id: rule.id });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create rule' });
  }
});

app.post('/rules/:id/approvers', authenticate, requireAdmin, async (req, res) => {
  try {
    const ruleId = req.params.id;
    const { approvers } = req.body;

    if (!Array.isArray(approvers) || approvers.length === 0) {
      return res.status(400).json({ error: 'approvers is required' });
    }

    const rule = await prisma.approvalRule.findFirst({
      where: { id: ruleId, companyId: req.auth.companyId },
    });

    if (!rule) {
      return res.status(404).json({ error: 'Rule not found' });
    }

    const approverIds = approvers.map((item) => item.user_id);
    const validUsers = await prisma.user.findMany({
      where: {
        id: { in: approverIds },
        companyId: req.auth.companyId,
      },
      select: { id: true },
    });

    const validSet = new Set(validUsers.map((user) => user.id));
    const hasInvalid = approverIds.some((id) => !validSet.has(id));

    if (hasInvalid) {
      return res.status(400).json({ error: 'One or more approvers are invalid' });
    }

    await prisma.ruleApprover.createMany({
      data: approvers.map((item) => ({
        ruleId,
        approverId: item.user_id,
        stepOrder: Number(item.step_order),
        isRequired: Boolean(item.is_required),
      })),
      skipDuplicates: true,
    });

    return res.status(201).json({ message: 'Approvers added' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to add rule approvers' });
  }
});

app.post('/rules/:id/conditional', authenticate, requireAdmin, async (req, res) => {
  try {
    const ruleId = req.params.id;
    const { approver_id: approverId, type } = req.body;

    if (!approverId || !type) {
      return res.status(400).json({ error: 'approver_id and type are required' });
    }

    if (type !== 'SPECIFIC_APPROVER') {
      return res.status(400).json({ error: 'Only SPECIFIC_APPROVER is supported' });
    }

    const [rule, user] = await Promise.all([
      prisma.approvalRule.findFirst({
        where: { id: ruleId, companyId: req.auth.companyId },
      }),
      prisma.user.findFirst({
        where: { id: approverId, companyId: req.auth.companyId },
      }),
    ]);

    if (!rule) {
      return res.status(404).json({ error: 'Rule not found' });
    }

    if (!user) {
      return res.status(400).json({ error: 'Invalid approver_id' });
    }

    await prisma.conditionalApprover.create({
      data: {
        ruleId,
        approverId,
        type,
      },
    });

    return res.status(201).json({ message: 'Conditional approver added' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to add conditional approver' });
  }
});

app.get('/expenses', authenticate, requireAdmin, async (req, res) => {
  try {
    const { status, employee } = req.query;

    const expenses = await prisma.expense.findMany({
      where: {
        companyId: req.auth.companyId,
        ...(status ? { status: String(status).toUpperCase() } : {}),
        ...(employee ? { employeeId: String(employee) } : {}),
      },
      include: {
        employee: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json(
      expenses.map((expense) => ({
        id: expense.id,
        employee: expense.employee.name,
        amount: expense.convertedAmount,
        status: expense.status,
      }))
    );
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch all expenses' });
  }
});

app.post('/expenses/:id/override', authenticate, requireAdmin, async (req, res) => {
  try {
    const expenseId = req.params.id;
    const { action } = req.body;

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ error: 'action must be APPROVE or REJECT' });
    }

    const expense = await prisma.expense.findFirst({
      where: { id: expenseId, companyId: req.auth.companyId },
    });

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    const finalStatus = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    await prisma.expense.update({
      where: { id: expenseId },
      data: { status: finalStatus },
    });

    return res.json({ status: finalStatus });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to override expense status' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Backend is running' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
