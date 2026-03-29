import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function DashboardLayout({ title, children }) {
  const navigate = useNavigate();
  const { user, company, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="dashboardContainer">
      <aside className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebarHeader">
          <h3>ClaimFlow</h3>
          <button
            className="toggleButton"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle sidebar"
          >
            ☰
          </button>
        </div>

        <nav className="sidebarNav" aria-label="Primary">
          {user?.role === 'ADMIN' && (
            <>
              <NavLink to="/admin/dashboard" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Dashboard</NavLink>
              <NavLink to="/admin/users" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Users</NavLink>
              <NavLink to="/admin/rules" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Rules</NavLink>
              <NavLink to="/admin/expenses" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Expenses</NavLink>
            </>
          )}

          {user?.role === 'MANAGER' && (
            <>
              <NavLink to="/manager/approvals" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Approval Queue</NavLink>
              <NavLink to="/employee/expenses" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>My Expenses</NavLink>
              <NavLink to="/employee/expenses/new" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Submit Expense</NavLink>
            </>
          )}

          {user?.role === 'EMPLOYEE' && (
            <>
              <NavLink to="/employee/dashboard" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Dashboard</NavLink>
              <NavLink to="/employee/expenses" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>My Expenses</NavLink>
              <NavLink to="/employee/expenses/new" className={({ isActive }) => (isActive ? 'navItem active' : 'navItem')}>Submit Expense</NavLink>
            </>
          )}
        </nav>

        <div className="sidebarFooter">
          <div className="userInfo">
            <div className="userAvatar">{user?.name?.[0] || 'U'}</div>
            <div className="userName">{user?.name || 'User'}</div>
            <div className="userRole">{user?.role} · {company?.base_currency || '-'}</div>
          </div>
          <button className="logoutButton" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>

      <main className="dashboardMain">
        <header className="dashboardHeader">
          <h1>{title}</h1>
          <div className="headerRight">
            <div className="userTag">
              {user?.name || 'User'} · {user?.role}
            </div>
          </div>
        </header>

        <div className="dashboardContent">
          {children}
        </div>
      </main>
    </div>
  );
}
