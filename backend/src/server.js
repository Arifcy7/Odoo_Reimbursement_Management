const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const multer = require('multer');
const { v2: cloudinary } = require('cloudinary');
const { EventEmitter } = require('events');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { ApprovalEngineService, ApprovalEngineError } = require('./services/approvalEngineService');

dotenv.config();

const app = express();
const prisma = new PrismaClient();
const workflowEvents = new EventEmitter();
const approvalEngineService = new ApprovalEngineService(prisma, workflowEvents);

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-secret';
const EXCHANGE_RATE_API_KEY = process.env.EXCHANGE_RATE_API_KEY || '';
const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || '';
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY || '';
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET || '';
const CLOUDINARY_FOLDER = process.env.CLOUDINARY_FOLDER || 'claimflow-receipts';
const MAILEROO_API_KEY = process.env.MAILEROO_API_KEY || '';
const MAILEROO_FROM_EMAIL = process.env.MAILEROO_FROM_EMAIL || '';
const MAILEROO_FROM_NAME = process.env.MAILEROO_FROM_NAME || 'Reimburze';
const MAILEROO_API_URL = process.env.MAILEROO_API_URL || 'https://smtp.maileroo.com/send';
const COUNTRY_CURRENCY_API_URL =
  process.env.COUNTRY_CURRENCY_API_URL ||
  'https://restcountries.com/v3.1/all?fields=name,currencies';

if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
  });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json());

workflowEvents.on('expense_created', (payload) => {
  console.log('[workflow] expense_created', payload);
});

workflowEvents.on('approval_completed', (payload) => {
  console.log('[workflow] approval_completed', payload);
});

function isCloudinaryConfigured() {
  return Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
}

function uploadReceiptToCloudinary(file) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: CLOUDINARY_FOLDER,
        resource_type: 'auto',
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }
        return resolve(result);
      }
    );

    stream.end(file.buffer);
  });
}

function normalizeRole(role) {
  return String(role || '').toUpperCase();
}

function generateTemporaryPassword(length = 12) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$!';
  const bytes = crypto.randomBytes(length);
  let output = '';

  for (let i = 0; i < length; i += 1) {
    output += alphabet[bytes[i] % alphabet.length];
  }

  return output;
}

async function sendMail({ to, subject, html, text }) {
  if (!MAILEROO_API_KEY || !MAILEROO_FROM_EMAIL) {
    return { delivered: false, reason: 'mail_not_configured' };
  }

  const payload = {
    from: {
      address: MAILEROO_FROM_EMAIL,
      name: MAILEROO_FROM_NAME,
    },
    to: [{ address: to }],
    subject,
    html,
    text,
  };

  const response = await fetch(MAILEROO_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': MAILEROO_API_KEY,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Mail send failed: ${response.status} ${errorText}`);
  }

  return { delivered: true };
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function formatDate(dateInput) {
  if (!dateInput) {
    return null;
  }
  return new Date(dateInput).toISOString().slice(0, 10);
}

function getSearchContains(value) {
  if (!value) {
    return undefined;
  }

  return {
    contains: String(value).trim(),
    mode: 'insensitive',
  };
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

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.auth?.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    return next();
  };
}

async function getCurrencyFromCountry(country) {
  if (!country) {
    return 'USD';
  }

  try {
    const response = await fetch(COUNTRY_CURRENCY_API_URL);
    if (!response.ok) {
      return 'USD';
    }

    const countries = await response.json();
    const normalizedCountry = String(country).trim().toLowerCase();
    const matchedCountry = countries.find((item) => {
      const common = item?.name?.common?.toLowerCase();
      const official = item?.name?.official?.toLowerCase();
      return common === normalizedCountry || official === normalizedCountry;
    });

    if (!matchedCountry?.currencies) {
      return 'USD';
    }

    const [code] = Object.keys(matchedCountry.currencies);
    return code || 'USD';
  } catch (error) {
    return 'USD';
  }
}

async function convertCurrency(amount, fromCurrency, toCurrency) {
  const normalizedFrom = String(fromCurrency || '').toUpperCase();
  const normalizedTo = String(toCurrency || '').toUpperCase();

  if (!normalizedFrom || !normalizedTo || normalizedFrom === normalizedTo) {
    return {
      convertedAmount: Number(amount),
      exchangeRate: 1,
      conversionSource: 'NONE',
    };
  }

  if (!EXCHANGE_RATE_API_KEY) {
    return {
      convertedAmount: Number(amount),
      exchangeRate: null,
      conversionSource: 'FALLBACK_NO_API_KEY',
    };
  }

  try {
    const endpoint = `https://v6.exchangerate-api.com/v6/${EXCHANGE_RATE_API_KEY}/latest/${normalizedFrom}`;
    const response = await fetch(endpoint);

    if (!response.ok) {
      return {
        convertedAmount: Number(amount),
        exchangeRate: null,
        conversionSource: 'FALLBACK_API_ERROR',
      };
    }

    const payload = await response.json();
    const rate = payload?.conversion_rates?.[normalizedTo];

    if (!rate) {
      return {
        convertedAmount: Number(amount),
        exchangeRate: null,
        conversionSource: 'FALLBACK_RATE_MISSING',
      };
    }

    return {
      convertedAmount: Number((Number(amount) * rate).toFixed(2)),
      exchangeRate: Number(rate),
      conversionSource: 'EXTERNAL_RATE',
    };
  } catch (error) {
    return {
      convertedAmount: Number(amount),
      exchangeRate: null,
      conversionSource: 'FALLBACK_EXCEPTION',
    };
  }
}

async function getCompanyRule(companyId, category, convertedAmount) {
  const rules = await prisma.approvalRule.findMany({
    where: {
      companyId,
      OR: [{ category: category || null }, { category: null }],
    },
    include: {
      approvers: { orderBy: { stepOrder: 'asc' } },
      conditionalApprovers: true,
    },
    orderBy: [{ category: 'desc' }, { createdAt: 'desc' }],
  });

  const categoryMatched = rules.filter((rule) => rule.category === category || !rule.category);
  const amountMatched = categoryMatched.filter((rule) => {
    const minOk = rule.minAmount == null || convertedAmount >= rule.minAmount;
    const maxOk = rule.maxAmount == null || convertedAmount <= rule.maxAmount;
    return minOk && maxOk;
  });

  return amountMatched[0] || null;
}

async function buildApprovalChain({ expenseId, employee, rule }) {
  const chain = [];

  if (rule?.isManagerApprover && employee.managerId) {
    chain.push({
      approverId: employee.managerId,
      stepOrder: 1,
      isRequired: true,
    });
  }

  const offset = chain.length;
  for (const configuredApprover of rule?.approvers || []) {
    chain.push({
      approverId: configuredApprover.approverId,
      stepOrder: configuredApprover.stepOrder + offset,
      isRequired: configuredApprover.isRequired,
    });
  }

  const deduplicated = [];
  const seen = new Set();
  for (const row of chain) {
    if (!row.approverId || row.approverId === employee.id) {
      continue;
    }

    const key = `${row.approverId}:${row.stepOrder}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduplicated.push(row);
  }

  if (deduplicated.length === 0) {
    return { count: 0, firstStep: null };
  }

  const firstStep = Math.min(...deduplicated.map((row) => row.stepOrder));

  await prisma.expenseApproval.createMany({
    data: deduplicated.map((row) => ({
      expenseId,
      approverId: row.approverId,
      stepOrder: row.stepOrder,
      isRequired: row.isRequired,
      isCurrent: row.stepOrder === firstStep,
    })),
    skipDuplicates: true,
  });

  return { count: deduplicated.length, firstStep };
}

function isRuleFinalizedBySpecificApprover(rule, conditionalApprovers, actorId, action) {
  if (action !== 'APPROVE') {
    return false;
  }

  if (!rule || !['SPECIFIC_APPROVER', 'HYBRID'].includes(rule.strategy)) {
    return false;
  }

  return conditionalApprovers.some(
    (item) => item.type === 'SPECIFIC_APPROVER' && item.approverId === actorId
  );
}

function isRuleFinalizedByPercentage(rule, conditionalApprovers, approvals, action) {
  if (action !== 'APPROVE') {
    return false;
  }

  let threshold = null;

  if (rule?.strategy === 'PERCENTAGE' || rule?.strategy === 'HYBRID') {
    threshold = rule.minApprovalPercentage;
  }

  if (threshold == null) {
    const conditional = conditionalApprovers.find(
      (item) => item.type === 'PERCENTAGE' && item.thresholdPercent != null
    );
    threshold = conditional?.thresholdPercent ?? null;
  }

  if (threshold == null) {
    return false;
  }

  const totalCount = approvals.length;
  const approvedCount = approvals.filter((item) => item.status === 'APPROVED').length;

  if (!totalCount) {
    return false;
  }

  const currentPercentage = (approvedCount / totalCount) * 100;
  return currentPercentage >= Number(threshold);
}

function isCurrentStepCompleted(stepApprovals) {
  if (!stepApprovals.length) {
    return false;
  }

  const required = stepApprovals.filter((item) => item.isRequired);
  const requiredPending = required.filter((item) => item.status === 'PENDING');
  const requiredRejected = required.filter((item) => item.status === 'REJECTED');

  if (requiredRejected.length > 0) {
    return false;
  }

  if (required.length > 0) {
    return requiredPending.length === 0;
  }

  const hasApproved = stepApprovals.some((item) => item.status === 'APPROVED');
  const hasPending = stepApprovals.some((item) => item.status === 'PENDING');

  return hasApproved || !hasPending;
}

async function finalizeExpense(expenseId, finalStatus) {
  await prisma.$transaction([
    prisma.expense.update({
      where: { id: expenseId },
      data: {
        status: finalStatus,
        finalizedAt: new Date(),
        currentStepOrder: null,
      },
    }),
    prisma.expenseApproval.updateMany({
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
}

async function moveToNextStep(expenseId) {
  const pendingApprovals = await prisma.expenseApproval.findMany({
    where: {
      expenseId,
      status: 'PENDING',
    },
    orderBy: { stepOrder: 'asc' },
  });

  if (!pendingApprovals.length) {
    await prisma.expense.update({
      where: { id: expenseId },
      data: {
        status: 'APPROVED',
        finalizedAt: new Date(),
        currentStepOrder: null,
      },
    });
    return null;
  }

  const nextStep = pendingApprovals[0].stepOrder;

  await prisma.$transaction([
    prisma.expenseApproval.updateMany({
      where: { expenseId },
      data: { isCurrent: false },
    }),
    prisma.expenseApproval.updateMany({
      where: {
        expenseId,
        stepOrder: nextStep,
        status: 'PENDING',
      },
      data: { isCurrent: true },
    }),
    prisma.expense.update({
      where: { id: expenseId },
      data: { currentStepOrder: nextStep },
    }),
  ]);

  return nextStep;
}

function mapExpenseSummary(expense) {
  const statusBadge = expense.isOverridden ? 'OVERRIDDEN' : expense.status;

  return {
    id: expense.id,
    employee_id: expense.employeeId,
    employee_name: expense.employee?.name,
    category: expense.category,
    description: expense.description,
    expense_date: formatDate(expense.expenseDate),
    amount: expense.amount,
    submitted_currency: expense.submittedCurrency,
    base_currency: expense.baseCurrency,
    converted_amount: expense.convertedAmount,
    exchange_rate: expense.exchangeRate,
    status: expense.status,
    status_badge: statusBadge,
    is_overridden: Boolean(expense.isOverridden),
    overridden_by_id: expense.overriddenById || null,
    overridden_at: expense.overriddenAt || null,
    current_step_order: expense.currentStepOrder,
    created_at: expense.createdAt,
  };
}

function buildMockOcrData({ originalName, amount, date, uploadedFile }) {
  const merchantGuess = String(originalName || '')
    .replace(/\.[^/.]+$/, '')
    .trim() || 'Unknown Merchant';

  return {
    merchant: merchantGuess,
    amount: amount == null ? null : Number((Number(amount) * 0.98).toFixed(2)),
    date: formatDate(date),
    confidence: 0.81,
    cloudinary_public_id: uploadedFile?.public_id || null,
  };
}

app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, country } = req.body;

    if (!name || !email || !password || !country) {
      return res.status(400).json({
        error: 'name, email, password and country are required',
      });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (existing) {
      return res.status(409).json({ error: 'Email already exists' });
    }

    const baseCurrency = await getCurrencyFromCountry(country);
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: `${name}'s Company`,
          country,
          baseCurrency,
        },
      });

      const user = await tx.user.create({
        data: {
          name,
          email: normalizedEmail,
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
      companyId: result.user.companyId,
    });

    return res.status(201).json({
      token,
      user: {
        id: result.user.id,
        name: result.user.name,
        role: result.user.role,
        company_id: result.user.companyId,
      },
      company: {
        id: result.company.id,
        base_currency: result.company.baseCurrency,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to signup user' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { company: true },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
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
        name: user.name,
        role: user.role,
        company_id: user.companyId,
      },
      company: {
        id: user.company.id,
        base_currency: user.company.baseCurrency,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to login user' });
  }
});

app.get('/api/auth/verify', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findFirst({
      where: {
        id: req.auth.userId,
        companyId: req.auth.companyId,
      },
      include: { company: true },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid token context' });
    }

    return res.json({
      valid: true,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        company_id: user.companyId,
      },
      company: {
        id: user.company.id,
        base_currency: user.company.baseCurrency,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to verify token' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'email is required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      return res.json({ message: 'If the email exists, reset instructions were sent' });
    }

    const temporaryPassword = generateTemporaryPassword(12);
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    const subject = 'Your temporary password';
    const text = `Hello ${user.name},\n\nYour temporary password is: ${temporaryPassword}\n\nPlease login and change it immediately.`;
    const html = `
      <p>Hello ${user.name},</p>
      <p>Your temporary password is:</p>
      <p><strong>${temporaryPassword}</strong></p>
      <p>Please login and change it immediately.</p>
    `;

    await sendMail({
      to: user.email,
      subject,
      html,
      text,
    });

    return res.json({ message: 'If the email exists, temporary password was sent' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to process forgot password request' });
  }
});

app.get('/api/users', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { companyId: req.auth.companyId },
      include: {
        manager: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json(
      users.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        manager_id: user.managerId,
        manager_name: user.manager?.name || null,
      }))
    );
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch users' });
  }
});

app.post('/api/users', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const { name, email, role, manager_id: managerId, send_password: sendPassword } = req.body;

    if (!name || !email || !role) {
      return res.status(400).json({ error: 'name, email and role are required' });
    }

    const normalizedRole = normalizeRole(role);
    if (!['ADMIN', 'MANAGER', 'EMPLOYEE'].includes(normalizedRole)) {
      return res.status(400).json({ error: 'role must be ADMIN, MANAGER or EMPLOYEE' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (existingUser) {
      return res.status(409).json({ error: 'Email already exists' });
    }

    if (managerId) {
      const manager = await prisma.user.findFirst({
        where: {
          id: managerId,
          companyId: req.auth.companyId,
          role: { in: ['MANAGER', 'ADMIN'] },
        },
      });

      if (!manager) {
        return res.status(400).json({ error: 'Invalid manager_id' });
      }
    }

    const temporaryPassword = generateTemporaryPassword(12);
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);

    const created = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        role: normalizedRole,
        managerId: managerId || null,
        passwordHash,
        companyId: req.auth.companyId,
      },
    });

    let passwordEmailSent = true;
    const shouldSendPassword = sendPassword !== false;

    if (shouldSendPassword) {
      try {
        await sendMail({
          to: created.email,
          subject: 'Your Reimburze account credentials',
          text: `Hello ${created.name},\n\nAn account has been created for you.\nEmail: ${created.email}\nTemporary password: ${temporaryPassword}\n\nPlease login and change your password immediately.`,
          html: `
            <p>Hello ${created.name},</p>
            <p>An account has been created for you.</p>
            <p><strong>Email:</strong> ${created.email}<br /><strong>Temporary password:</strong> ${temporaryPassword}</p>
            <p>Please login and change your password immediately.</p>
          `,
        });
      } catch (_error) {
        passwordEmailSent = true;
      }
    }

    return res.status(201).json({
      id: created.id,
      role: created.role,
      password_email_sent: passwordEmailSent,
      message: 'User created',
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create user' });
  }
});

app.post('/api/users/:id/resend-password', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const userId = req.params.id;

    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        companyId: req.auth.companyId,
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const temporaryPassword = generateTemporaryPassword(12);
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    try {
      await sendMail({
        to: user.email,
        subject: 'Your new temporary password',
        text: `Hello ${user.name},\n\nYour new temporary password is: ${temporaryPassword}\n\nPlease login and change your password immediately.`,
        html: `
          <p>Hello ${user.name},</p>
          <p>Your new temporary password is:</p>
          <p><strong>${temporaryPassword}</strong></p>
          <p>Please login and change your password immediately.</p>
        `,
      });
    } catch (_error) {
      // Intentionally ignored to preserve a uniform UX response.
    }

    return res.json({ message: 'Password email sent successfully' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to resend password email' });
  }
});

app.patch('/api/users/:id/manager', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const userId = req.params.id;
    const { manager_id: managerId } = req.body;

    if (!managerId) {
      return res.status(400).json({ error: 'manager_id is required' });
    }

    if (managerId === userId) {
      return res.status(400).json({ error: 'User cannot be their own manager' });
    }

    const [targetUser, manager] = await Promise.all([
      prisma.user.findFirst({
        where: {
          id: userId,
          companyId: req.auth.companyId,
        },
      }),
      prisma.user.findFirst({
        where: {
          id: managerId,
          companyId: req.auth.companyId,
          role: { in: ['MANAGER', 'ADMIN'] },
        },
      }),
    ]);

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (targetUser.role === 'ADMIN') {
      return res.status(400).json({ error: 'Admin cannot have a manager' });
    }

    if (!manager) {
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

app.post('/api/expenses', authenticate, async (req, res) => {
  try {
    const { amount, currency, category, description, date } = req.body;

    if (amount == null || !currency || !category || !date) {
      return res.status(400).json({ error: 'amount, currency, category and date are required' });
    }

    const employee = await prisma.user.findFirst({
      where: {
        id: req.auth.userId,
        companyId: req.auth.companyId,
      },
      include: { company: true },
    });

    if (!employee) {
      return res.status(404).json({ error: 'User not found' });
    }

    const submittedAmount = Number(amount);
    if (Number.isNaN(submittedAmount) || submittedAmount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }

    const submittedCurrency = String(currency).toUpperCase();
    const conversion = await convertCurrency(
      submittedAmount,
      submittedCurrency,
      employee.company.baseCurrency
    );

    const created = await prisma.expense.create({
      data: {
        companyId: req.auth.companyId,
        employeeId: req.auth.userId,
        approvalRuleId: null,
        amount: submittedAmount,
        submittedCurrency,
        baseCurrency: employee.company.baseCurrency,
        convertedAmount: conversion.convertedAmount,
        exchangeRate: conversion.exchangeRate,
        category,
        description: description || null,
        expenseDate: new Date(date),
        status: 'PENDING',
      },
    });

    const chainResult = await approvalEngineService.createApprovalChain(created.id, {
      actorUserId: req.auth.userId,
    });

    return res.status(201).json({
      expense_id: created.id,
      status: chainResult.status,
      current_step_order: chainResult.currentStep,
      rule_debug: chainResult.ruleSelection,
      conversion,
    });
  } catch (error) {
    if (error instanceof ApprovalEngineError) {
      return res.status(error.statusCode).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to submit expense' });
  }
});

app.post('/api/expenses/draft', authenticate, async (req, res) => {
  try {
    const { amount, currency, category, description, date } = req.body;

    const employee = await prisma.user.findFirst({
      where: {
        id: req.auth.userId,
        companyId: req.auth.companyId,
      },
      include: { company: true },
    });

    if (!employee) {
      return res.status(404).json({ error: 'User not found' });
    }

    const submittedAmount = Number(amount || 0);
    const normalizedCurrency = String(currency || employee.company.baseCurrency || 'USD').toUpperCase();
    const normalizedCategory = String(category || 'Other');
    const expenseDate = date ? new Date(date) : new Date();

    const conversion = await convertCurrency(
      submittedAmount,
      normalizedCurrency,
      employee.company.baseCurrency
    );

    const created = await prisma.expense.create({
      data: {
        companyId: req.auth.companyId,
        employeeId: req.auth.userId,
        approvalRuleId: null,
        amount: submittedAmount,
        submittedCurrency: normalizedCurrency,
        baseCurrency: employee.company.baseCurrency,
        convertedAmount: conversion.convertedAmount,
        exchangeRate: conversion.exchangeRate,
        category: normalizedCategory,
        description: description || null,
        expenseDate,
        status: 'DRAFT',
      },
    });

    return res.status(201).json({
      expense_id: created.id,
      status: 'DRAFT',
      message: 'Draft saved',
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to save draft expense' });
  }
});

app.patch('/api/expenses/:id/draft', authenticate, async (req, res) => {
  try {
    const expenseId = req.params.id;
    const { amount, currency, category, description, date } = req.body;

    const expense = await prisma.expense.findFirst({
      where: {
        id: expenseId,
        companyId: req.auth.companyId,
        employeeId: req.auth.userId,
      },
      include: { company: true },
    });

    if (!expense) {
      return res.status(404).json({ error: 'Draft expense not found' });
    }

    if (expense.status !== 'DRAFT') {
      return res.status(409).json({ error: 'Only DRAFT expenses can be edited' });
    }

    const nextAmount = amount == null ? expense.amount : Number(amount);
    const nextCurrency = String(currency || expense.submittedCurrency).toUpperCase();
    const conversion = await convertCurrency(nextAmount, nextCurrency, expense.baseCurrency);

    const updated = await prisma.expense.update({
      where: { id: expenseId },
      data: {
        amount: nextAmount,
        submittedCurrency: nextCurrency,
        convertedAmount: conversion.convertedAmount,
        exchangeRate: conversion.exchangeRate,
        category: category || expense.category,
        description: description == null ? expense.description : description,
        expenseDate: date ? new Date(date) : expense.expenseDate,
      },
    });

    return res.json({
      expense_id: updated.id,
      status: updated.status,
      message: 'Draft updated',
      conversion,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to update draft expense' });
  }
});

app.post('/api/expenses/:id/submit', authenticate, async (req, res) => {
  try {
    const expenseId = req.params.id;

    const expense = await prisma.expense.findFirst({
      where: {
        id: expenseId,
        companyId: req.auth.companyId,
        employeeId: req.auth.userId,
      },
    });

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    if (expense.status !== 'DRAFT') {
      return res.status(409).json({ error: 'Only draft expenses can be submitted' });
    }

    if (!expense.amount || !expense.submittedCurrency || !expense.category || !expense.expenseDate) {
      return res.status(400).json({ error: 'Draft is incomplete and cannot be submitted' });
    }

    await prisma.expense.update({
      where: { id: expenseId },
      data: {
        status: 'PENDING',
      },
    });

    const chainResult = await approvalEngineService.createApprovalChain(expenseId, {
      actorUserId: req.auth.userId,
    });

    return res.json({
      expense_id: expenseId,
      status: chainResult.status,
      current_step_order: chainResult.currentStep,
      rule_debug: chainResult.ruleSelection,
      message: 'Draft submitted for approval',
    });
  } catch (error) {
    if (error instanceof ApprovalEngineError) {
      return res.status(error.statusCode).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to submit draft expense' });
  }
});

app.get('/api/expenses/my', authenticate, async (req, res) => {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';

    const expenses = await prisma.expense.findMany({
      where: {
        companyId: req.auth.companyId,
        employeeId: req.auth.userId,
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { category: getSearchContains(search) },
                { description: getSearchContains(search) },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    const summary = {
      total_submitted: expenses.length,
      total_draft: expenses.filter((item) => item.status === 'DRAFT').length,
      total_pending: expenses.filter((item) => item.status === 'PENDING').length,
      total_approved: expenses.filter((item) => item.status === 'APPROVED').length,
      total_rejected: expenses.filter((item) => item.status === 'REJECTED').length,
    };

    return res.json({
      summary,
      expenses: expenses.map((expense) => mapExpenseSummary(expense)),
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch your expenses' });
  }
});

app.get('/api/expenses/:id', authenticate, async (req, res) => {
  try {
    const expense = await prisma.expense.findFirst({
      where: {
        id: req.params.id,
        companyId: req.auth.companyId,
      },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            managerId: true,
          },
        },
        approvals: {
          include: {
            approver: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
          },
          orderBy: [{ stepOrder: 'asc' }, { createdAt: 'asc' }],
        },
        receipt: true,
        approvalRule: {
          include: {
            conditionalApprovers: true,
          },
        },
      },
    });

    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    const canView =
      req.auth.role === 'ADMIN' ||
      expense.employeeId === req.auth.userId ||
      expense.employee.managerId === req.auth.userId ||
      expense.approvals.some((approval) => approval.approverId === req.auth.userId);

    if (!canView) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        entityType: 'expense',
        entityId: expense.id,
      },
      orderBy: { timestamp: 'desc' },
      take: 100,
    });

    const latestRuleAudit = auditLogs.find((item) => item.action === 'RULE_APPLIED');
    const currentStepPending = expense.approvals
      .filter((item) => item.isCurrent && item.status === 'PENDING')
      .map((item) => ({
        approver_id: item.approverId,
        approver_name: item.approver.name,
        step_order: item.stepOrder,
      }));

    const canCurrentUserAct = expense.approvals.some(
      (item) =>
        item.approverId === req.auth.userId &&
        item.status === 'PENDING' &&
        item.isCurrent &&
        expense.status === 'PENDING'
    );

    const approvedCount = expense.approvals.filter((item) => item.status === 'APPROVED').length;
    const totalApprovers = expense.approvals.length;
    const progressPercent = totalApprovers
      ? Number(((approvedCount / totalApprovers) * 100).toFixed(2))
      : 0;

    const statusBadge = expense.isOverridden ? 'OVERRIDDEN' : expense.status;

    return res.json({
      ...mapExpenseSummary(expense),
      status_badge: statusBadge,
      timeline: expense.approvals.map((approval) => ({
        id: approval.id,
        approver_id: approval.approverId,
        approver_name: approval.approver.name,
        approver_role: approval.approver.role,
        step_order: approval.stepOrder,
        is_required: approval.isRequired,
        is_current: approval.isCurrent,
        status: approval.status,
        comment: approval.comment,
        acted_at: approval.actedAt,
      })),
      receipt: expense.receipt
        ? {
            file_url: expense.receipt.fileUrl,
            ocr_amount: expense.receipt.ocrAmount,
            ocr_date: expense.receipt.ocrDate,
            ocr_merchant: expense.receipt.ocrMerchant,
            ocr_payload: expense.receipt.ocrPayload,
          }
        : null,
      rule: expense.approvalRule
        ? {
            id: expense.approvalRule.id,
            name: expense.approvalRule.name,
            strategy: expense.approvalRule.strategy,
            min_amount: expense.approvalRule.minAmount,
            max_amount: expense.approvalRule.maxAmount,
            is_manager_approver: expense.approvalRule.isManagerApprover,
            min_approval_percentage: expense.approvalRule.minApprovalPercentage,
            conditional_approvers: expense.approvalRule.conditionalApprovers,
          }
        : null,
      rule_debug: latestRuleAudit
        ? {
            rule_id: latestRuleAudit.metadata?.rule_id || null,
            reason: latestRuleAudit.metadata?.reason || null,
          }
        : {
            rule_id: null,
            reason: 'Rule debug information is unavailable for this expense.',
          },
      approval_context: {
        can_current_user_act: canCurrentUserAct,
        current_step_order: expense.currentStepOrder,
        pending_approvers: currentStepPending,
        approved_count: approvedCount,
        total_approvers: totalApprovers,
        approval_progress_percent: progressPercent,
      },
      audit_trail: auditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        performed_by: log.performedBy,
        timestamp: log.timestamp,
        metadata: log.metadata,
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch expense detail' });
  }
});

app.post('/api/ocr/preview', authenticate, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'file is required' });
    }

    const ocrData = buildMockOcrData({
      originalName: req.file.originalname,
      amount: null,
      date: null,
      uploadedFile: null,
    });

    return res.json({
      ocr_data: ocrData,
      message: 'OCR preview generated',
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to preview OCR' });
  }
});

app.post('/api/expenses/:id/receipt', authenticate, upload.single('file'), async (req, res) => {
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

    if (req.auth.role !== 'ADMIN' && expense.employeeId !== req.auth.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        error:
          'Receipt storage is unavailable. Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.',
      });
    }

    const uploadedFile = await uploadReceiptToCloudinary(req.file);
    const fileUrl = uploadedFile.secure_url;

    let overridePayload = null;
    if (req.body.ocr_override) {
      try {
        overridePayload = JSON.parse(String(req.body.ocr_override));
      } catch (_error) {
        return res.status(400).json({ error: 'ocr_override must be valid JSON' });
      }
    }
    const generatedOcrData = buildMockOcrData({
      originalName: req.file.originalname,
      amount: expense.amount,
      date: expense.expenseDate,
      uploadedFile,
    });

    const ocrData = {
      ...generatedOcrData,
      ...(overridePayload
        ? {
            merchant: overridePayload.merchant || generatedOcrData.merchant,
            amount: overridePayload.amount == null ? generatedOcrData.amount : Number(overridePayload.amount),
            date: overridePayload.date || generatedOcrData.date,
            confidence:
              overridePayload.confidence == null
                ? generatedOcrData.confidence
                : Number(overridePayload.confidence),
          }
        : {}),
    };

    await prisma.receipt.upsert({
      where: { expenseId },
      update: {
        fileUrl,
        ocrAmount: ocrData.amount,
        ocrDate: ocrData.date ? new Date(ocrData.date) : null,
        ocrMerchant: ocrData.merchant,
        ocrPayload: ocrData,
      },
      create: {
        expenseId,
        fileUrl,
        ocrAmount: ocrData.amount,
        ocrDate: ocrData.date ? new Date(ocrData.date) : null,
        ocrMerchant: ocrData.merchant,
        ocrPayload: ocrData,
      },
    });

    await prisma.expense.update({
      where: { id: expenseId },
      data: {
        description: expense.description || `Receipt: ${ocrData.merchant}`,
      },
    });

    await prisma.auditLog.create({
      data: {
        entityType: 'expense',
        entityId: expenseId,
        action: 'RECEIPT_UPLOADED',
        performedBy: req.auth.userId,
        metadata: {
          file_url: fileUrl,
          ocr_confidence: ocrData.confidence,
        },
      },
    });

    return res.json({
      receipt_url: fileUrl,
      ocr_data: ocrData,
      autofill: {
        description: `Receipt: ${ocrData.merchant}`,
        suggested_amount: ocrData.amount,
        suggested_date: ocrData.date,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to upload receipt' });
  }
});

app.get('/api/approvals/pending', authenticate, async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';

    const pendingApprovals = await prisma.expenseApproval.findMany({
      where: {
        approverId: req.auth.userId,
        status: 'PENDING',
        isCurrent: true,
        expense: {
          companyId: req.auth.companyId,
          status: 'PENDING',
          ...(search
            ? {
                OR: [
                  { category: getSearchContains(search) },
                  { description: getSearchContains(search) },
                  { employee: { name: getSearchContains(search) } },
                ],
              }
            : {}),
        },
      },
      include: {
        expense: {
          include: {
            employee: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: [{ stepOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return res.json(
      pendingApprovals.map((entry) => ({
        approval_id: entry.id,
        expense_id: entry.expenseId,
        actionable: true,
        is_current_step: entry.isCurrent,
        step_order: entry.stepOrder,
        employee_id: entry.expense.employee.id,
        employee_name: entry.expense.employee.name,
        category: entry.expense.category,
        amount: entry.expense.amount,
        submitted_currency: entry.expense.submittedCurrency,
        converted_amount: entry.expense.convertedAmount,
        base_currency: entry.expense.baseCurrency,
        expense_date: formatDate(entry.expense.expenseDate),
        current_step_order: entry.expense.currentStepOrder,
      }))
    );
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch pending approvals' });
  }
});

app.post('/api/approvals/:expenseId/action', authenticate, async (req, res) => {
  try {
    const expenseId = req.params.expenseId;
    const action = String(req.body.action || '').toUpperCase();
    const comment = req.body.comment ? String(req.body.comment).trim() : null;

    const result = await approvalEngineService.processApprovalAction(expenseId, req.auth.userId, action, {
      comment,
      companyId: req.auth.companyId,
    });

    return res.json({
      status: result.status,
      next_step: result.nextStep,
      reason: result.reason,
    });
  } catch (error) {
    if (error instanceof ApprovalEngineError) {
      return res.status(error.statusCode).json({ error: error.message });
    }

    return res.status(500).json({ error: 'Failed to process approval action' });
  }
});

app.get('/api/rules', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const rules = await prisma.approvalRule.findMany({
      where: { companyId: req.auth.companyId },
      include: {
        approvers: {
          include: {
            approver: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
          },
          orderBy: { stepOrder: 'asc' },
        },
        conditionalApprovers: {
          include: {
            approver: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json(
      rules.map((rule) => ({
        id: rule.id,
        name: rule.name,
        category: rule.category,
        strategy: rule.strategy,
        min_amount: rule.minAmount,
        max_amount: rule.maxAmount,
        is_manager_approver: rule.isManagerApprover,
        min_approval_percentage: rule.minApprovalPercentage,
        approvers: rule.approvers.map((item) => ({
          user_id: item.approverId,
          user_name: item.approver.name,
          role: item.approver.role,
          step_order: item.stepOrder,
          is_required: item.isRequired,
          weight: item.weight,
        })),
        conditional_approvers: rule.conditionalApprovers.map((item) => ({
          id: item.id,
          type: item.type,
          approver_id: item.approverId,
          approver_name: item.approver?.name || null,
          threshold_percent: item.thresholdPercent,
        })),
      }))
    );
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch rules' });
  }
});

app.post('/api/rules', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const {
      name,
      category,
      strategy,
      min_amount: minAmount,
      max_amount: maxAmount,
      is_manager_approver: isManagerApprover,
      min_approval_percentage: minApprovalPercentage,
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    const normalizedStrategy = normalizeRole(strategy || 'SEQUENTIAL');
    if (!['SEQUENTIAL', 'PERCENTAGE', 'SPECIFIC_APPROVER', 'HYBRID'].includes(normalizedStrategy)) {
      return res.status(400).json({ error: 'Invalid strategy' });
    }

    if (
      (normalizedStrategy === 'PERCENTAGE' || normalizedStrategy === 'HYBRID') &&
      (minApprovalPercentage == null || Number(minApprovalPercentage) <= 0)
    ) {
      return res.status(400).json({ error: 'min_approval_percentage is required for this strategy' });
    }

    if (
      minApprovalPercentage != null &&
      (Number(minApprovalPercentage) < 1 || Number(minApprovalPercentage) > 100)
    ) {
      return res.status(400).json({ error: 'min_approval_percentage must be between 1 and 100' });
    }

    const createdRule = await prisma.approvalRule.create({
      data: {
        companyId: req.auth.companyId,
        name,
        category: category || null,
        strategy: normalizedStrategy,
        minAmount: minAmount == null ? null : Number(minAmount),
        maxAmount: maxAmount == null ? null : Number(maxAmount),
        isManagerApprover: Boolean(isManagerApprover),
        minApprovalPercentage:
          minApprovalPercentage == null ? null : Number(minApprovalPercentage),
      },
    });

    return res.status(201).json({ rule_id: createdRule.id });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create rule' });
  }
});

app.post('/api/rules/:id/approvers', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const ruleId = req.params.id;
    const { approvers } = req.body;

    if (!Array.isArray(approvers) || approvers.length === 0) {
      return res.status(400).json({ error: 'approvers is required' });
    }

    const rule = await prisma.approvalRule.findFirst({
      where: {
        id: ruleId,
        companyId: req.auth.companyId,
      },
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

    if (validUsers.length !== approverIds.length) {
      return res.status(400).json({ error: 'One or more approvers are invalid' });
    }

    const normalizedApprovers = approvers.map((item) => ({
      user_id: item.user_id,
      step_order: Number(item.step_order),
      is_required: Boolean(item.is_required),
      weight: item.weight == null ? null : Number(item.weight),
    }));

    if (rule.strategy === 'SEQUENTIAL') {
      const invalid = normalizedApprovers.some((item) => Number.isNaN(item.step_order) || item.step_order < 1);
      if (invalid) {
        return res.status(400).json({ error: 'step_order must be a positive number for SEQUENTIAL rules' });
      }
    }

    const finalApprovers =
      rule.strategy === 'SEQUENTIAL'
        ? normalizedApprovers
        : normalizedApprovers.map((item) => ({ ...item, step_order: 1 }));

    await prisma.$transaction([
      prisma.ruleApprover.deleteMany({ where: { ruleId } }),
      prisma.ruleApprover.createMany({
        data: finalApprovers.map((item) => ({
          ruleId,
          approverId: item.user_id,
          stepOrder: item.step_order,
          isRequired: item.is_required,
          weight: item.weight,
        })),
      }),
    ]);

    return res.status(201).json({ message: 'Approvers configured' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to configure rule approvers' });
  }
});

app.post('/api/rules/:id/conditional', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const ruleId = req.params.id;
    const {
      type,
      approver_id: approverId,
      threshold_percent: thresholdPercent,
    } = req.body;

    const normalizedType = normalizeRole(type);
    if (!['SPECIFIC_APPROVER', 'PERCENTAGE'].includes(normalizedType)) {
      return res.status(400).json({ error: 'type must be SPECIFIC_APPROVER or PERCENTAGE' });
    }

    const rule = await prisma.approvalRule.findFirst({
      where: {
        id: ruleId,
        companyId: req.auth.companyId,
      },
    });

    if (!rule) {
      return res.status(404).json({ error: 'Rule not found' });
    }

    if (normalizedType === 'SPECIFIC_APPROVER') {
      if (!approverId) {
        return res.status(400).json({ error: 'approver_id is required for SPECIFIC_APPROVER' });
      }

      const user = await prisma.user.findFirst({
        where: {
          id: approverId,
          companyId: req.auth.companyId,
        },
      });

      if (!user) {
        return res.status(400).json({ error: 'Invalid approver_id' });
      }
    }

    if (normalizedType === 'PERCENTAGE' && thresholdPercent == null) {
      return res.status(400).json({ error: 'threshold_percent is required for PERCENTAGE' });
    }

    if (
      normalizedType === 'PERCENTAGE' &&
      (Number(thresholdPercent) < 1 || Number(thresholdPercent) > 100)
    ) {
      return res.status(400).json({ error: 'threshold_percent must be between 1 and 100' });
    }

    const conditional = await prisma.conditionalApprover.create({
      data: {
        ruleId,
        type: normalizedType,
        approverId: approverId || null,
        thresholdPercent:
          thresholdPercent == null ? null : Number(thresholdPercent),
      },
    });

    return res.status(201).json({
      id: conditional.id,
      message: 'Conditional approver configured',
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to configure conditional approver' });
  }
});

app.get('/api/expenses', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
    const employeeId = req.query.employee ? String(req.query.employee) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : '';

    const expenses = await prisma.expense.findMany({
      where: {
        companyId: req.auth.companyId,
        ...(status ? { status } : {}),
        ...(employeeId ? { employeeId } : {}),
        ...(search
          ? {
              OR: [
                { category: getSearchContains(search) },
                { description: getSearchContains(search) },
                { employee: { name: getSearchContains(search) } },
              ],
            }
          : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json(expenses.map((expense) => mapExpenseSummary(expense)));
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch all expenses' });
  }
});

app.post('/api/expenses/:id/override', authenticate, requireRole('ADMIN'), async (req, res) => {
  try {
    const expenseId = req.params.id;
    const action = String(req.body.action || '').toUpperCase();
    const comment = req.body.comment ? String(req.body.comment).trim() : null;

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ error: 'action must be APPROVE or REJECT' });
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

    const finalStatus = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    await prisma.$transaction(async (tx) => {
      await tx.expense.update({
        where: { id: expenseId },
        data: {
          status: finalStatus,
          finalizedAt: new Date(),
          currentStepOrder: null,
          isOverridden: true,
          overriddenById: req.auth.userId,
          overriddenAt: new Date(),
        },
      });

      await tx.expenseApproval.updateMany({
        where: {
          expenseId,
          status: 'PENDING',
        },
        data: {
          status: 'SKIPPED',
          isCurrent: false,
          actedAt: new Date(),
        },
      });

      await tx.expenseApproval.create({
        data: {
          expenseId,
          approverId: req.auth.userId,
          stepOrder: 0,
          isRequired: true,
          isCurrent: false,
          status: finalStatus === 'APPROVED' ? 'APPROVED' : 'REJECTED',
          comment: comment || `Admin override: ${action}`,
          actedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: 'expense',
          entityId: expenseId,
          action: 'OVERRIDE_APPLIED',
          performedBy: req.auth.userId,
          metadata: {
            final_status: finalStatus,
            comment: comment || `Admin override: ${action}`,
          },
        },
      });
    });

    return res.json({ status: finalStatus, status_badge: 'OVERRIDDEN', message: 'Override applied' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to override expense status' });
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({ status: 'ok', message: 'Backend is running', db: 'connected' });
  } catch (error) {
    return res.json({ status: 'ok', message: 'Backend is running', db: 'not_connected' });
  }
});

app.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'Receipt file too large. Maximum allowed size is 15MB.',
      });
    }

    return res.status(400).json({
      error: `Upload error: ${error.message}`,
    });
  }

  if (error) {
    return res.status(500).json({ error: 'Internal server error' });
  }

  return next();
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
