import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Layout
import { MainLayout } from './layouts/MainLayout';

// Pages
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { EmployeeLoginPage } from './pages/EmployeeLoginPage';
import { SignUpPage } from './pages/SignUpPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { NotFoundPage } from './pages/NotFoundPage';

import { AdminDashboard } from './pages/dashboard/AdminDashboard';
import { EmployeeDashboard } from './pages/dashboard/EmployeeDashboard';
import { ExpenseSubmitPage } from './pages/dashboard/ExpenseSubmitPage';
import { ExpenseDetailPage } from './pages/dashboard/ExpenseDetailPage';
import { ManagerApprovalsPage } from './pages/dashboard/ManagerApprovalsPage';
import { ApprovalDetailPage } from './pages/dashboard/ApprovalDetailPage';
import { AdminUsersPage } from './pages/dashboard/AdminUsersPage';
import { AdminRulesPage } from './pages/dashboard/AdminRulesPage';
import { AdminExpensesPage } from './pages/dashboard/AdminExpensesPage';

function LandingRedirect() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return null;
  }

  if (!isAuthenticated || !user?.role) {
    return <LandingPage />;
  }

  if (user.role === 'ADMIN') {
    return <Navigate to="/admin/dashboard" replace />;
  }

  if (user.role === 'MANAGER') {
    return <Navigate to="/manager/approvals" replace />;
  }

  return <Navigate to="/employee/dashboard" replace />;
}

function PrivateRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export function AppRouter() {
  return (
    <Routes>
      {/* Public routes */}
      <Route element={<MainLayout />}>
        <Route path="/" element={<LandingRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/user-login" element={<EmployeeLoginPage />} />
        <Route path="/employee-login" element={<EmployeeLoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route
        path="/admin/dashboard"
        element={
          <PrivateRoute allowedRoles={['ADMIN']}>
            <AdminDashboard />
          </PrivateRoute>
        }
      />

      <Route
        path="/admin/users"
        element={
          <PrivateRoute allowedRoles={['ADMIN']}>
            <AdminUsersPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/admin/rules"
        element={
          <PrivateRoute allowedRoles={['ADMIN']}>
            <AdminRulesPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/admin/expenses"
        element={
          <PrivateRoute allowedRoles={['ADMIN']}>
            <AdminExpensesPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/employee/dashboard"
        element={
          <PrivateRoute allowedRoles={['EMPLOYEE', 'MANAGER']}>
            <EmployeeDashboard />
          </PrivateRoute>
        }
      />

      <Route
        path="/employee/expenses"
        element={
          <PrivateRoute allowedRoles={['EMPLOYEE', 'MANAGER']}>
            <EmployeeDashboard />
          </PrivateRoute>
        }
      />

      <Route
        path="/employee/expenses/new"
        element={
          <PrivateRoute allowedRoles={['EMPLOYEE', 'MANAGER']}>
            <ExpenseSubmitPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/employee/expenses/:id"
        element={
          <PrivateRoute allowedRoles={['EMPLOYEE', 'MANAGER', 'ADMIN']}>
            <ExpenseDetailPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/manager/approvals"
        element={
          <PrivateRoute allowedRoles={['MANAGER', 'ADMIN']}>
            <ManagerApprovalsPage />
          </PrivateRoute>
        }
      />

      <Route
        path="/manager/approvals/:id"
        element={
          <PrivateRoute allowedRoles={['MANAGER', 'ADMIN']}>
            <ApprovalDetailPage />
          </PrivateRoute>
        }
      />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
