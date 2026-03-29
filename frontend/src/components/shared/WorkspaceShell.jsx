import { NavLink, useNavigate } from 'react-router-dom';
import { useMemo } from 'react';
import { BrandMark } from './BrandMark';
import { getStoredAuth, clearAuth } from '../../utils/auth';

export function WorkspaceShell({ title, children }) {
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
