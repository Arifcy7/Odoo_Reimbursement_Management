import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function EmployeeDashboard() {
  const navigate = useNavigate();

  const [myExpenses, setMyExpenses] = useState([]);
  const [stats, setStats] = useState({
    totalSubmitted: 0,
    totalPending: 0,
    totalApproved: 0,
    totalRejected: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    const fetchMyExpenses = async () => {
      try {
        setLoading(true);
        const response = await apiClient.get('/expenses/my');
        setMyExpenses(response.data?.expenses || []);
        setStats({
          totalSubmitted: response.data?.summary?.total_submitted || 0,
          totalPending: response.data?.summary?.total_pending || 0,
          totalApproved: response.data?.summary?.total_approved || 0,
          totalRejected: response.data?.summary?.total_rejected || 0,
        });
      } catch (err) {
        setError(err.message || 'Failed to load expenses');
      } finally {
        setLoading(false);
      }
    };

    fetchMyExpenses();
  }, []);

  const filteredExpenses = filter === 'all'
    ? myExpenses
    : myExpenses.filter(e => e.status.toLowerCase() === filter.toLowerCase());

  return (
    <DashboardLayout title="My Reimbursements">
      <div className="dashboardGrid">
        {/* Summary Cards */}
        <div className="statsGrid">
          <div className="statCard">
            <h3>Total Submitted</h3>
            <p className="statValue">{stats.totalSubmitted}</p>
          </div>
          <div className="statCard">
            <h3>Pending</h3>
            <p className="statValue pending">{stats.totalPending}</p>
          </div>
          <div className="statCard">
            <h3>Approved</h3>
            <p className="statValue approved">{stats.totalApproved}</p>
          </div>
          <div className="statCard">
            <h3>Rejected</h3>
            <p className="statValue rejected">{stats.totalRejected}</p>
          </div>
        </div>

        {/* My Expenses Section */}
        <div className="contentCard">
          <div className="cardHeader">
            <h2>My Expense Reports</h2>
            <button
              className="button primary"
                onClick={() => navigate('/employee/expenses/new')}
            >
              Submit New Expense
            </button>
          </div>

          <div className="filterBar">
            <button
              className={`filterButton ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All
            </button>
            <button
              className={`filterButton ${filter === 'pending' ? 'active' : ''}`}
              onClick={() => setFilter('pending')}
            >
              Pending
            </button>
            <button
              className={`filterButton ${filter === 'approved' ? 'active' : ''}`}
              onClick={() => setFilter('approved')}
            >
              Approved
            </button>
            <button
              className={`filterButton ${filter === 'rejected' ? 'active' : ''}`}
              onClick={() => setFilter('rejected')}
            >
              Rejected
            </button>
          </div>

          {error && <div className="errorAlert">{error}</div>}

          {loading ? (
            <p className="loading">Loading expenses...</p>
          ) : filteredExpenses.length === 0 ? (
            <div className="emptyState">
              <p>No expenses found</p>
              <button
                className="button primary"
                onClick={() => navigate('/employee/expenses/new')}
              >
                Submit Your First Expense
              </button>
            </div>
          ) : (
            <div className="tableWrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Current Step</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.map(expense => (
                    <tr key={expense.id}>
                      <td>{new Date(expense.expense_date).toLocaleDateString()}</td>
                      <td>{expense.category}</td>
                      <td>{expense.description || '-'}</td>
                      <td>
                        {expense.amount.toFixed(2)} {expense.submitted_currency}
                        <div style={{ fontSize: '0.75rem', color: '#666' }}>
                          {expense.converted_amount.toFixed(2)} {expense.base_currency}
                        </div>
                      </td>
                      <td>{expense.current_step_order || '-'}</td>
                      <td>
                        <span className={`badge ${String(expense.status_badge || expense.status).toLowerCase()}`}>
                          {expense.status_badge || expense.status}
                        </span>
                      </td>
                      <td className="actions">
                        <button
                          className="button small secondary"
                          onClick={() => navigate(`/employee/expenses/${expense.id}`)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Quick Stats */}
        <div className="quickStatsCard">
          <h3>This Month</h3>
          <div className="stat">
            <span>Submitted:</span>
            <strong>{myExpenses.length} expenses</strong>
          </div>
          <div className="stat">
            <span>Total Amount:</span>
            <strong>
              {myExpenses
                .reduce((sum, e) => sum + Number(e.converted_amount || 0), 0)
                .toFixed(2)}{' '}
              {myExpenses[0]?.base_currency || 'USD'}
            </strong>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
