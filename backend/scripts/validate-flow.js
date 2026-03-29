const API_BASE = 'http://localhost:5000/api';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function request(path, options = {}, token) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch (_error) {
    payload = null;
  }

  if (!response.ok) {
    const errorMsg = payload?.error || JSON.stringify(payload) || response.statusText;
    throw new Error(`${response.status} ${path}: ${errorMsg}`);
  }

  return payload;
}

async function login(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

async function main() {
  const suffix = Date.now();
  const adminEmail = `admin.${suffix}@claimflow.dev`;
  const managerEmail = `manager.${suffix}@claimflow.dev`;
  const employeeEmail = `employee.${suffix}@claimflow.dev`;

  console.log('1) Signup admin');
  const signup = await request('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      name: `Admin ${suffix}`,
      email: adminEmail,
      password: 'Admin@12345',
      country: 'United States',
    }),
  });

  assert(signup?.token, 'Signup did not return token');
  const adminToken = signup.token;
  const adminId = signup.user.id;

  console.log('2) Create users');
  const manager = await request(
    '/users',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Manager ${suffix}`,
        email: managerEmail,
        role: 'MANAGER',
      }),
    },
    adminToken
  );

  const employee = await request(
    '/users',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Employee ${suffix}`,
        email: employeeEmail,
        role: 'EMPLOYEE',
      }),
    },
    adminToken
  );

  assert(manager?.id, 'Manager create failed');
  assert(employee?.id, 'Employee create failed');

  await request(
    `/users/${employee.id}/manager`,
    {
      method: 'PATCH',
      body: JSON.stringify({ manager_id: manager.id }),
    },
    adminToken
  );

  console.log('3) Create rule');
  const rule = await request(
    '/rules',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Default Flow ${suffix}`,
        category: 'Travel',
        strategy: 'SEQUENTIAL',
        is_manager_approver: true,
      }),
    },
    adminToken
  );

  assert(rule?.rule_id, 'Rule create failed');

  await request(
    `/rules/${rule.rule_id}/approvers`,
    {
      method: 'POST',
      body: JSON.stringify({
        approvers: [
          {
            user_id: adminId,
            step_order: 1,
            is_required: true,
          },
        ],
      }),
    },
    adminToken
  );

  await request(
    `/rules/${rule.rule_id}/conditional`,
    {
      method: 'POST',
      body: JSON.stringify({
        type: 'SPECIFIC_APPROVER',
        approver_id: adminId,
      }),
    },
    adminToken
  );

  const managerLogin = await login(managerEmail, '12345678');
  const employeeLogin = await login(employeeEmail, '12345678');
  const adminLogin = await login(adminEmail, 'Admin@12345');

  const managerToken = managerLogin.token;
  const employeeToken = employeeLogin.token;
  const adminTokenFresh = adminLogin.token;

  console.log('4) Submit expenses');
  const expenseApprove = await request(
    '/expenses',
    {
      method: 'POST',
      body: JSON.stringify({
        amount: 120.5,
        currency: 'USD',
        category: 'Travel',
        description: 'Client taxi',
        date: '2026-03-29',
      }),
    },
    employeeToken
  );

  const expenseManagerReject = await request(
    '/expenses',
    {
      method: 'POST',
      body: JSON.stringify({
        amount: 80,
        currency: 'USD',
        category: 'Travel',
        description: 'Personal meal mislabeled',
        date: '2026-03-29',
      }),
    },
    employeeToken
  );

  const expenseAdminReject = await request(
    '/expenses',
    {
      method: 'POST',
      body: JSON.stringify({
        amount: 260,
        currency: 'USD',
        category: 'Travel',
        description: 'Unclear invoice',
        date: '2026-03-29',
      }),
    },
    employeeToken
  );

  console.log('5) Manager approve/reject');
  await request(
    `/approvals/${expenseApprove.expense_id}/action`,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'APPROVE', comment: 'Manager approved' }),
    },
    managerToken
  );

  await request(
    `/approvals/${expenseManagerReject.expense_id}/action`,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'REJECT', comment: 'Manager rejected' }),
    },
    managerToken
  );

  await request(
    `/approvals/${expenseAdminReject.expense_id}/action`,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'APPROVE', comment: 'Forward to admin' }),
    },
    managerToken
  );

  console.log('6) Admin approve/reject');
  await request(
    `/approvals/${expenseApprove.expense_id}/action`,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'APPROVE', comment: 'Admin approved' }),
    },
    adminTokenFresh
  );

  await request(
    `/approvals/${expenseAdminReject.expense_id}/action`,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'REJECT', comment: 'Admin rejected' }),
    },
    adminTokenFresh
  );

  const detailApprove = await request(`/expenses/${expenseApprove.expense_id}`, {}, adminTokenFresh);
  const detailManagerReject = await request(
    `/expenses/${expenseManagerReject.expense_id}`,
    {},
    adminTokenFresh
  );
  const detailAdminReject = await request(
    `/expenses/${expenseAdminReject.expense_id}`,
    {},
    adminTokenFresh
  );

  assert(detailApprove.status === 'APPROVED', 'Expected expenseApprove to be APPROVED');
  assert(
    detailManagerReject.status === 'REJECTED',
    'Expected expenseManagerReject to be REJECTED'
  );
  assert(detailAdminReject.status === 'REJECTED', 'Expected expenseAdminReject to be REJECTED');

  console.log('--- Validation Summary ---');
  console.log(`Admin email: ${adminEmail}`);
  console.log(`Manager email: ${managerEmail}`);
  console.log(`Employee email: ${employeeEmail}`);
  console.log(`Expense approve path: ${expenseApprove.expense_id} => ${detailApprove.status}`);
  console.log(
    `Expense manager reject path: ${expenseManagerReject.expense_id} => ${detailManagerReject.status}`
  );
  console.log(
    `Expense admin reject path: ${expenseAdminReject.expense_id} => ${detailAdminReject.status}`
  );
  console.log('Flow validation completed successfully.');
}

main().catch((error) => {
  console.error('Flow validation failed:', error.message);
  process.exit(1);
});
