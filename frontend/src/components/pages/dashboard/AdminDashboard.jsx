import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function AdminDashboard() {
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    totalExpenses: 0,
    pendingExpenses: 0,
    approvedExpenses: 0,
    totalAmount: 0
  });
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        const response = await apiClient.get('/expenses');
        const allExpenses = response.data || [];

        setExpenses(allExpenses.slice(0, 10));
        setStats({
          totalExpenses: allExpenses.length,
          pendingExpenses: allExpenses.filter((item) => item.status === 'PENDING').length,
          approvedExpenses: allExpenses.filter((item) => item.status === 'APPROVED').length,
          totalAmount: allExpenses.reduce(
            (sum, item) => sum + Number(item.converted_amount || 0),
            0
          ),
        });
      } catch (err) {
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const handleApprove = async (expenseId) => {
    try {
      await apiClient.post(`/expenses/${expenseId}/override`, {
        action: 'APPROVE',
        comment: 'Admin quick approval',
      });
      setExpenses(prev => prev.map(e =>
        e.id === expenseId ? { ...e, status: 'APPROVED' } : e
      ));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReject = async (expenseId) => {
    try {
      await apiClient.post(`/expenses/${expenseId}/override`, {
        action: 'REJECT',
        comment: 'Admin quick rejection',
      });
      setExpenses(prev => prev.map(e =>
        e.id === expenseId ? { ...e, status: 'REJECTED' } : e
      ));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <DashboardLayout title="Admin Dashboard">
      <div className="dashboardGrid">
        {/* Statistics Cards */}
        <div className="statsGrid">
          <div className="statCard">
            <h3>Total Expenses</h3>
            <p className="statValue">{stats.totalExpenses}</p>
          </div>
          <div className="statCard">
            <h3>Pending</h3>
            <p className="statValue pending">{stats.pendingExpenses}</p>
          </div>
          <div className="statCard">
            <h3>Approved</h3>
            <p className="statValue approved">{stats.approvedExpenses}</p>
          </div>
          <div className="statCard">
            <h3>Total Amount</h3>
            <p className="statValue">${stats.totalAmount.toFixed(2)}</p>
          </div>
        </div>

        {/* Pending Expenses Table */}
        <div className="contentCard">
          <div className="cardHeader">
            <h2>Pending Expenses</h2>
            <button
              className="button secondary"
              onClick={() => navigate('/admin/expenses')}
            >
              View All
            </button>
          </div>

          {error && <div className="errorAlert">{error}</div>}

          {loading ? (
            <p className="loading">Loading expenses...</p>
          ) : expenses.length === 0 ? (
            <p className="empty">No expenses to review</p>
          ) : (
            <div className="tableWrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Amount</th>
                    <th>Base</th>
                    <th>Category</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map(expense => (
                    <tr key={expense.id}>
                      <td>{expense.employee_name || '-'}</td>
                      <td>{expense.amount.toFixed(2)} {expense.submitted_currency}</td>
                      <td>{expense.converted_amount.toFixed(2)} {expense.base_currency}</td>
                      <td>{expense.category}</td>
                      <td>{new Date(expense.expense_date).toLocaleDateString()}</td>
                      <td><span className={`badge ${String(expense.status_badge || expense.status).toLowerCase()}`}>{expense.status_badge || expense.status}</span></td>
                      <td className="actions">
                        <button
                          className="button small secondary"
                          onClick={() => navigate(`/employee/expenses/${expense.id}`)}
                        >
                          View
                        </button>
                        <button
                          className="button small approve"
                          onClick={() => handleApprove(expense.id)}
                          disabled={expense.status !== 'PENDING'}
                        >
                          Approve
                        </button>
                        <button
                          className="button small reject"
                          onClick={() => handleReject(expense.id)}
                          disabled={expense.status !== 'PENDING'}
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="quickActionCard">
          <h3>Quick Actions</h3>
          <ul className="actionList">
            <li>
              <button
                className="actionButton"
                onClick={() => navigate('/admin/users')}
              >
                Manage Users
              </button>
            </li>
            <li>
              <button
                className="actionButton"
                onClick={() => navigate('/admin/rules')}
              >
                Configure Rules
              </button>
            </li>
            <li>
              <button
                className="actionButton"
                onClick={() => navigate('/manager/approvals')}
              >
                Open Approval Queue
              </button>
            </li>
          </ul>
        </div>
      </div>
    </DashboardLayout>
  );
}
