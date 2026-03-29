import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
const PROJECT_NAME = 'Reimburze-Reimbursement Management';

function getStoredAuth() {
  const token = localStorage.getItem('authToken') || '';
  const user = JSON.parse(localStorage.getItem('authUser') || 'null');
  return { token, user };
}

function clearAuth() {
  localStorage.removeItem('authToken');
  localStorage.removeItem('authUser');
}

async function request(path, method, payload, token, isMultipart = false) {
  const headers = {};

  if (!isMultipart) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: payload
      ? isMultipart
        ? payload
        : JSON.stringify(payload)
      : undefined,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : null;

  if (!response.ok) {
    throw new Error(data?.error || 'Request failed');
  }

  return data;
}

function BrandMark() {
  return (
    <div className="brandMark">
      <img src="/assets/only_logo.png" alt="Reimburze logo" />
      <div>
        <p className="brandTitle">Reimburze</p>
        <p className="brandSub">Reimbursement Management</p>
      </div>
    </div>
  );
}

function AuthCard({
  title,
  subtitle,
  fields,
  submitLabel,
  onSubmit,
  footer,
  error,
  loading,
}) {
  return (
    <section className="authPage">
      <article className="authShowcase">
        <BrandMark />
        <h1>
          Managing finance
          <span> with editorial precision.</span>
        </h1>
        <p>
          A high-end reimbursement system engineered for clarity, speed, and
          uncompromising data integrity.
        </p>
        <img
          className="bannerLogo"
          src="/assets/banner_logo.png"
          alt="Reimburze banner"
        />
      </article>

      <article className="authFormCard">
        <h2>{title}</h2>
        <p>{subtitle}</p>
        <form className="form" onSubmit={onSubmit}>
          {fields}
          <button className="button" type="submit" disabled={loading}>
            {loading ? 'Please wait...' : submitLabel}
          </button>
        </form>
        {error ? <p className="error">{error}</p> : null}
        {footer ? <div className="authFooter">{footer}</div> : null}
      </article>
    </section>
  );
}

function SignupPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    country: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const onSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const data = await request('/auth/signup', 'POST', formData);
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('authUser', JSON.stringify(data.user));
      navigate('/app/admin/expenses');
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title="Create Account"
      subtitle="Start your 14-day free trial today."
      submitLabel="Create Account"
      loading={loading}
      error={error}
      onSubmit={onSubmit}
      footer={<p>Already have an account? <NavLink to="/login">Sign in</NavLink></p>}
      fields={
        <>
          <input
            className="input"
            placeholder="Full name"
            value={formData.name}
            onChange={(event) => setFormData({ ...formData, name: event.target.value })}
            required
          />
          <input
            className="input"
            type="email"
            placeholder="Email"
            value={formData.email}
            onChange={(event) => setFormData({ ...formData, email: event.target.value })}
            required
          />
          <input
            className="input"
            type="password"
            placeholder="Password"
            value={formData.password}
            onChange={(event) => setFormData({ ...formData, password: event.target.value })}
            required
          />
          <input
            className="input"
            placeholder="Country"
            value={formData.country}
            onChange={(event) => setFormData({ ...formData, country: event.target.value })}
            required
          />
        </>
      }
    />
  );
}

function LoginPage({ userMode = false }) {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const onSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const data = await request('/auth/login', 'POST', formData);
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('authUser', JSON.stringify(data.user));

      if (data.user.role === 'ADMIN') {
        navigate('/app/admin/expenses');
      } else {
        navigate('/app/employee/dashboard');
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title={userMode ? 'User Login' : 'Welcome back'}
      subtitle={
        userMode
          ? 'Login for users created by admin.'
          : 'Please enter your credentials to access your account.'
      }
      submitLabel="Login"
      loading={loading}
      error={error}
      onSubmit={onSubmit}
      footer={
        <>
          {userMode ? (
            <p>Default admin-created user password: 123456</p>
          ) : (
            <p>
              Don&apos;t have an account? <NavLink to="/signup">Create one</NavLink>
            </p>
          )}
        </>
      }
      fields={
        <>
          <input
            className="input"
            type="email"
            placeholder="Email"
            value={formData.email}
            onChange={(event) => setFormData({ ...formData, email: event.target.value })}
            required
          />
          <input
            className="input"
            type="password"
            placeholder="Password"
            value={formData.password}
            onChange={(event) => setFormData({ ...formData, password: event.target.value })}
            required
          />
        </>
      }
    />
  );
}

function WorkspaceShell({ title, children }) {
  const navigate = useNavigate();
  const { user } = getStoredAuth();

  const menuItems = useMemo(() => {
    const common = [
      { to: '/app/employee/dashboard', label: 'Dashboard' },
      { to: '/app/employee/submit', label: 'Submit Expense' },
      { to: '/app/manager/approvals', label: 'Approvals' },
    ];

    if (user?.role === 'ADMIN') {
      return [
        { to: '/app/admin/expenses', label: 'All Expenses' },
        { to: '/app/admin/rules', label: 'Approval Rules' },
        { to: '/app/admin/users', label: 'Users' },
        ...common,
      ];
    }

    return common;
  }, [user?.role]);

  return (
    <section className="workspace">
      <aside className="sidebar">
        <BrandMark />
        <nav>
          {menuItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? 'sideLink active' : 'sideLink')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <button
          className="button secondary"
          type="button"
          onClick={() => {
            clearAuth();
            navigate('/login');
          }}
        >
          Logout
        </button>
      </aside>

      <main className="workspaceMain">
        <header className="topbar">
          <p className="pageTitle">{title}</p>
          <div className="userTag">{user?.name || 'User'} · {user?.role}</div>
        </header>
        {children}
      </main>
    </section>
  );
}

function EmployeeDashboardPage() {
  const { token } = getStoredAuth();
  const [status, setStatus] = useState('');
  const [expenses, setExpenses] = useState([]);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const query = status ? `?status=${status}` : '';
      const data = await request(`/expenses/my${query}`, 'GET', undefined, token);
      setExpenses(data);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  useEffect(() => {
    load();
  }, [status]);

  return (
    <WorkspaceShell title="Employee Dashboard">
      <div className="panelRow">
        <article className="panelCard">
          <h3>My Expenses</h3>
          <select className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{expense.id.slice(0, 6)}</td>
                    <td>{expense.category}</td>
                    <td>{expense.amount}</td>
                    <td>{expense.status}</td>
                    <td>{expense.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {error ? <p className="error">{error}</p> : null}
        </article>
      </div>
    </WorkspaceShell>
  );
}

function SubmitExpensePage() {
  const { token } = getStoredAuth();
  const [formData, setFormData] = useState({
    amount: '',
    currency: 'USD',
    category: 'Food',
    description: '',
    date: new Date().toISOString().slice(0, 10),
  });
  const [expenseId, setExpenseId] = useState('');
  const [file, setFile] = useState(null);
  const [ocrData, setOcrData] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submitExpense = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      const data = await request('/expenses', 'POST', formData, token);
      setExpenseId(data.expense_id);
      setMessage(`Expense ${data.expense_id} submitted with status ${data.status}`);
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  const uploadReceipt = async () => {
    if (!file || !expenseId) {
      setError('Submit an expense first and then choose a receipt file');
      return;
    }

    setError('');

    try {
      const form = new FormData();
      form.append('file', file);
      const data = await request(`/expenses/${expenseId}/receipt`, 'POST', form, token, true);
      setOcrData(data.ocr_data);
    } catch (uploadError) {
      setError(uploadError.message);
    }
  };

  return (
    <WorkspaceShell title="Submit Expense">
      <div className="panelRow twoCol">
        <article className="panelCard">
          <h3>Expense Details</h3>
          <form className="form" onSubmit={submitExpense}>
            <input
              className="input"
              type="number"
              step="0.01"
              placeholder="Amount"
              value={formData.amount}
              onChange={(event) => setFormData({ ...formData, amount: event.target.value })}
              required
            />
            <input
              className="input"
              placeholder="Currency"
              value={formData.currency}
              onChange={(event) =>
                setFormData({ ...formData, currency: event.target.value.toUpperCase() })
              }
              required
            />
            <input
              className="input"
              placeholder="Category"
              value={formData.category}
              onChange={(event) => setFormData({ ...formData, category: event.target.value })}
              required
            />
            <input
              className="input"
              placeholder="Description"
              value={formData.description}
              onChange={(event) =>
                setFormData({ ...formData, description: event.target.value })
              }
            />
            <input
              className="input"
              type="date"
              value={formData.date}
              onChange={(event) => setFormData({ ...formData, date: event.target.value })}
              required
            />
            <button className="button" type="submit">Submit Expense</button>
          </form>
          {message ? <p className="success">{message}</p> : null}
          {error ? <p className="error">{error}</p> : null}
        </article>

        <article className="panelCard">
          <h3>Upload Receipt (OCR)</h3>
          <input
            className="input"
            type="file"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          <button className="button" type="button" onClick={uploadReceipt}>
            Upload Receipt
          </button>
          {ocrData ? <pre className="result">{JSON.stringify(ocrData, null, 2)}</pre> : null}
        </article>
      </div>
    </WorkspaceShell>
  );
}

function ManagerApprovalsPage() {
  const { token } = getStoredAuth();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    try {
      const data = await request('/approvals/pending', 'GET', undefined, token);
      setItems(data);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAction = async (expenseId, action) => {
    setError('');
    setMessage('');

    try {
      const data = await request(
        `/approvals/${expenseId}/action`,
        'POST',
        { action, comment: action === 'APPROVE' ? 'Looks good' : 'Rejected by reviewer' },
        token
      );
      setMessage(`Expense ${expenseId} moved to ${data.status}`);
      await load();
    } catch (actionError) {
      setError(actionError.message);
    }
  };

  return (
    <WorkspaceShell title="Approval Queue">
      <article className="panelCard">
        <h3>Pending Approvals</h3>
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>Expense</th>
                <th>Employee</th>
                <th>Amount</th>
                <th>Category</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.expense_id}>
                  <td>{item.expense_id.slice(0, 8)}</td>
                  <td>{item.employee}</td>
                  <td>{item.amount}</td>
                  <td>{item.category}</td>
                  <td>
                    <div className="actionRow">
                      <button className="button" type="button" onClick={() => handleAction(item.expense_id, 'APPROVE')}>
                        Approve
                      </button>
                      <button className="button secondary" type="button" onClick={() => handleAction(item.expense_id, 'REJECT')}>
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {message ? <p className="success">{message}</p> : null}
      </article>
    </WorkspaceShell>
  );
}

function RulesPage() {
  const { token } = getStoredAuth();
  const [rules, setRules] = useState([]);
  const [users, setUsers] = useState([]);
  const [createRuleForm, setCreateRuleForm] = useState({
    name: '',
    category: 'Food',
    is_manager_approver: true,
    min_approval_percentage: 60,
  });
  const [ruleApproverForm, setRuleApproverForm] = useState({
    rule_id: '',
    user_id: '',
    step_order: 1,
    is_required: true,
  });
  const [conditionalForm, setConditionalForm] = useState({
    rule_id: '',
    approver_id: '',
    type: 'SPECIFIC_APPROVER',
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [ruleData, userData] = await Promise.all([
        request('/rules', 'GET', undefined, token),
        request('/users', 'GET', undefined, token),
      ]);
      setRules(ruleData);
      setUsers(userData);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createRule = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      const data = await request('/rules', 'POST', createRuleForm, token);
      setMessage(`Rule created: ${data.rule_id}`);
      await load();
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  const addApprover = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      await request(
        `/rules/${ruleApproverForm.rule_id}/approvers`,
        'POST',
        {
          approvers: [
            {
              user_id: ruleApproverForm.user_id,
              step_order: Number(ruleApproverForm.step_order),
              is_required: Boolean(ruleApproverForm.is_required),
            },
          ],
        },
        token
      );
      setMessage('Approver added to rule');
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  const addConditional = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      await request(
        `/rules/${conditionalForm.rule_id}/conditional`,
        'POST',
        conditionalForm,
        token
      );
      setMessage('Conditional approver added');
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  return (
    <WorkspaceShell title="Approval Rules">
      <div className="panelRow threeCol">
        <article className="panelCard">
          <h3>Rules List</h3>
          <ul className="simpleList">
            {rules.map((rule) => (
              <li key={rule.id}>{rule.name}</li>
            ))}
          </ul>
        </article>

        <article className="panelCard">
          <h3>Create Rule</h3>
          <form className="form" onSubmit={createRule}>
            <input className="input" placeholder="Rule name" value={createRuleForm.name} onChange={(event) => setCreateRuleForm({ ...createRuleForm, name: event.target.value })} required />
            <input className="input" placeholder="Category" value={createRuleForm.category} onChange={(event) => setCreateRuleForm({ ...createRuleForm, category: event.target.value })} required />
            <input className="input" type="number" placeholder="Min approval percentage" value={createRuleForm.min_approval_percentage} onChange={(event) => setCreateRuleForm({ ...createRuleForm, min_approval_percentage: Number(event.target.value) })} required />
            <label className="checkLine">
              <input type="checkbox" checked={createRuleForm.is_manager_approver} onChange={(event) => setCreateRuleForm({ ...createRuleForm, is_manager_approver: event.target.checked })} />
              Manager is approver
            </label>
            <button className="button" type="submit">Create Rule</button>
          </form>
        </article>

        <article className="panelCard">
          <h3>Add Approvers</h3>
          <form className="form" onSubmit={addApprover}>
            <select className="input" value={ruleApproverForm.rule_id} onChange={(event) => setRuleApproverForm({ ...ruleApproverForm, rule_id: event.target.value })} required>
              <option value="">Select rule</option>
              {rules.map((rule) => (
                <option key={rule.id} value={rule.id}>{rule.name}</option>
              ))}
            </select>
            <select className="input" value={ruleApproverForm.user_id} onChange={(event) => setRuleApproverForm({ ...ruleApproverForm, user_id: event.target.value })} required>
              <option value="">Select user</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </select>
            <input className="input" type="number" value={ruleApproverForm.step_order} onChange={(event) => setRuleApproverForm({ ...ruleApproverForm, step_order: Number(event.target.value) })} required />
            <button className="button" type="submit">Add Approver</button>
          </form>

          <h3>Add Conditional Approver</h3>
          <form className="form" onSubmit={addConditional}>
            <select className="input" value={conditionalForm.rule_id} onChange={(event) => setConditionalForm({ ...conditionalForm, rule_id: event.target.value })} required>
              <option value="">Select rule</option>
              {rules.map((rule) => (
                <option key={rule.id} value={rule.id}>{rule.name}</option>
              ))}
            </select>
            <select className="input" value={conditionalForm.approver_id} onChange={(event) => setConditionalForm({ ...conditionalForm, approver_id: event.target.value })} required>
              <option value="">Select approver</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </select>
            <button className="button" type="submit">Add Conditional</button>
          </form>
        </article>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="success">{message}</p> : null}
    </WorkspaceShell>
  );
}

function AdminExpensesPage() {
  const { token } = getStoredAuth();
  const [status, setStatus] = useState('');
  const [employee, setEmployee] = useState('');
  const [users, setUsers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadUsers = async () => {
    try {
      const data = await request('/users', 'GET', undefined, token);
      setUsers(data);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  const loadExpenses = async () => {
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (employee) params.set('employee', employee);
      const query = params.toString() ? `?${params.toString()}` : '';

      const data = await request(`/expenses${query}`, 'GET', undefined, token);
      setExpenses(data);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [status, employee]);

  const overrideStatus = async (expenseId, action) => {
    setError('');
    setMessage('');

    try {
      const data = await request(
        `/expenses/${expenseId}/override`,
        'POST',
        { action },
        token
      );
      setMessage(`Expense ${expenseId} overridden to ${data.status}`);
      await loadExpenses();
    } catch (overrideError) {
      setError(overrideError.message);
    }
  };

  return (
    <WorkspaceShell title="All Expenses">
      <article className="panelCard">
        <div className="filtersRow">
          <select className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All status</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <select className="input" value={employee} onChange={(event) => setEmployee(event.target.value)}>
            <option value="">All employees</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>{user.name}</option>
            ))}
          </select>
        </div>

        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Employee</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Override</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <td>{expense.id.slice(0, 8)}</td>
                  <td>{expense.employee}</td>
                  <td>{expense.amount}</td>
                  <td>{expense.status}</td>
                  <td>
                    <div className="actionRow">
                      <button className="button" type="button" onClick={() => overrideStatus(expense.id, 'APPROVE')}>
                        Approve
                      </button>
                      <button className="button secondary" type="button" onClick={() => overrideStatus(expense.id, 'REJECT')}>
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {error ? <p className="error">{error}</p> : null}
        {message ? <p className="success">{message}</p> : null}
      </article>
    </WorkspaceShell>
  );
}

function UserManagementPage() {
  const { token } = getStoredAuth();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'EMPLOYEE',
    manager_id: '',
  });

  const loadUsers = async () => {
    try {
      const data = await request('/users', 'GET', undefined, token);
      setUsers(data);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const createUser = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      await request('/users', 'POST', {
        ...form,
        manager_id: form.role === 'ADMIN' ? null : form.manager_id || null,
      }, token);
      setMessage('User created');
      setForm({ name: '', email: '', role: 'EMPLOYEE', manager_id: '' });
      await loadUsers();
    } catch (createError) {
      setError(createError.message);
    }
  };

  return (
    <WorkspaceShell title="Users">
      <div className="panelRow twoCol">
        <article className="panelCard">
          <h3>Add User</h3>
          <form className="form" onSubmit={createUser}>
            <input className="input" placeholder="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            <input className="input" type="email" placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
            <select className="input" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
              <option value="EMPLOYEE">EMPLOYEE</option>
              <option value="ADMIN">ADMIN</option>
            </select>
            <select className="input" value={form.manager_id} onChange={(event) => setForm({ ...form, manager_id: event.target.value })} disabled={form.role === 'ADMIN'}>
              <option value="">No manager</option>
              {users.filter((user) => user.role !== 'ADMIN').map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </select>
            <button className="button" type="submit">Create User</button>
          </form>
          <p className="hint">Default password for newly created users is 123456.</p>
        </article>

        <article className="panelCard">
          <h3>User List</h3>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Manager</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.role}</td>
                    <td>{user.manager_id || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="success">{message}</p> : null}
    </WorkspaceShell>
  );
}

function ExpenseDetailPage() {
  const { token } = getStoredAuth();
  const { id } = useParams();
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const data = await request(`/expenses/${id}`, 'GET', undefined, token);
        setDetail(data);
      } catch (loadError) {
        setError(loadError.message);
      }
    };

    load();
  }, [id]);

  return (
    <WorkspaceShell title="Expense Detail">
      <article className="panelCard">
        {detail ? <pre className="result">{JSON.stringify(detail, null, 2)}</pre> : null}
        {error ? <p className="error">{error}</p> : null}
      </article>
    </WorkspaceShell>
  );
}

function ProtectedWorkspace() {
  const { token, user } = getStoredAuth();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Routes>
      <Route path="employee/dashboard" element={<EmployeeDashboardPage />} />
      <Route path="employee/submit" element={<SubmitExpensePage />} />
      <Route path="manager/approvals" element={<ManagerApprovalsPage />} />
      <Route path="admin/rules" element={user.role === 'ADMIN' ? <RulesPage /> : <Navigate to="/app/employee/dashboard" replace />} />
      <Route path="admin/expenses" element={user.role === 'ADMIN' ? <AdminExpensesPage /> : <Navigate to="/app/employee/dashboard" replace />} />
      <Route path="admin/users" element={user.role === 'ADMIN' ? <UserManagementPage /> : <Navigate to="/app/employee/dashboard" replace />} />
      <Route path="expenses/:id" element={<ExpenseDetailPage />} />
      <Route path="*" element={<Navigate to={user.role === 'ADMIN' ? '/app/admin/expenses' : '/app/employee/dashboard'} replace />} />
    </Routes>
  );
}

function LandingPage() {
  const navigate = useNavigate();

  return (
    <section className="landingPage">
      <nav className="landingNav">
        <BrandMark />
        <div className="navLinks">
          <button className="navLink" onClick={() => navigate('/login')}>Admin Login</button>
          <button className="navLink" onClick={() => navigate('/user-login')}>Employee Login</button>
          <button className="navLink secondary" onClick={() => navigate('/signup')}>Sign Up</button>
        </div>
      </nav>

      <main className="landingHero">
        <div className="heroContent">
          <h1 className="heroTitle">
            Reimbursement Made <span>Simple</span>
          </h1>
          <p className="heroSubtitle">
            Streamline your expense management. Submit, review, and approve reimbursements with uncompromising precision and speed.
          </p>

          <div className="heroFeatures">
            <div className="featureCard">
              <div className="featureIcon">📝</div>
              <h3>For Employees</h3>
              <p>Submit expenses effortlessly with receipt OCR, track approvals in real-time, and get paid faster.</p>
              <button className="button" onClick={() => navigate('/employee-login')}>
                Employee Login
              </button>
            </div>

            <div className="featureCard">
              <div className="featureIcon">✓</div>
              <h3>For Managers</h3>
              <p>Review and approve pending expenses with intelligent workflow routing and approval chains.</p>
              <button className="button" onClick={() => navigate('/login')}>
                Manager Portal
              </button>
            </div>

            <div className="featureCard">
              <div className="featureIcon">⚙️</div>
              <h3>For Admins</h3>
              <p>Configure approval rules, manage users and currencies, and maintain full oversight of all reimbursements.</p>
              <button className="button" onClick={() => navigate('/login')}>
                Admin Dashboard
              </button>
            </div>
          </div>

          <div className="heroBannerSection">
            <img src="/assets/banner_logo.png" alt="Reimburze Banner" className="heroBanner" />
          </div>
        </div>

        <div className="heroIllustration">
          <svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" className="illustrationSvg">
            <defs>
              <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#b54f34', stopOpacity: 0.3 }} />
                <stop offset="100%" style={{ stopColor: '#92513b', stopOpacity: 0.1 }} />
              </linearGradient>
            </defs>
            <rect width="400" height="400" fill="url(#grad1)" rx="20" />
            <circle cx="200" cy="120" r="60" fill="#b54f34" opacity="0.2" />
            <rect x="140" y="200" width="120" height="100" rx="10" fill="#b54f34" opacity="0.15" />
            <circle cx="80" cy="300" r="40" fill="#b54f34" opacity="0.1" />
            <circle cx="320" cy="280" r="50" fill="#b54f34" opacity="0.12" />
          </svg>
        </div>
      </main>

      <footer className="landingFooter">
        <p>&copy; 2026 Reimburze. Reimbursement Management Excellence.</p>
      </footer>
    </section>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/user-login" element={<LoginPage userMode />} />
      <Route path="/employee-login" element={<LoginPage userMode />} />
      <Route path="/app/*" element={<ProtectedWorkspace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
