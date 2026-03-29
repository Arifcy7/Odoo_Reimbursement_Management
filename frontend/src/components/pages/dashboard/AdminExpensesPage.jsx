import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function AdminExpensesPage() {
  const navigate = useNavigate();
  const [expenses, setExpenses] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (search) params.set('search', search);
      const response = await apiClient.get(`/expenses${params.toString() ? `?${params.toString()}` : ''}`);
      setExpenses(response.data || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch expenses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const override = async (expenseId, action) => {
    try {
      setError('');
      await apiClient.post(`/expenses/${expenseId}/override`, {
        action,
        comment: `Admin ${action}`,
      });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to apply override');
    }
  };

  return (
    <DashboardLayout title="All Expenses">
      <div className="contentCard">
        <div className="cardHeader">
          <h2>Expense Registry</h2>
          <div className="actions">
            <input className="input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" />
            <select className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All</option>
              <option value="PENDING">PENDING</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            <button className="button secondary" onClick={loadData}>Apply</button>
          </div>
        </div>

        {loading ? <p className="loading">Loading expenses...</p> : null}
        {error ? <div className="errorAlert">{error}</div> : null}

        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Badge</th>
                <th>Current Step</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((item) => (
                <tr key={item.id}>
                  <td>{item.employee_name || '-'}</td>
                  <td>{item.category}</td>
                  <td>
                    {item.amount.toFixed(2)} {item.submitted_currency}
                    <div style={{ fontSize: '0.75rem', color: '#666' }}>
                      {item.converted_amount.toFixed(2)} {item.base_currency}
                    </div>
                  </td>
                  <td><span className={`badge ${item.status.toLowerCase()}`}>{item.status}</span></td>
                  <td>
                    <span className={`badge ${String(item.status_badge || item.status).toLowerCase()}`}>
                      {item.status_badge || item.status}
                    </span>
                  </td>
                  <td>{item.current_step_order || '-'}</td>
                  <td className="actions">
                    <button className="button small secondary" onClick={() => navigate(`/employee/expenses/${item.id}`)}>View</button>
                    <button className="button small approve" onClick={() => override(item.id, 'APPROVE')}>Approve</button>
                    <button className="button small reject" onClick={() => override(item.id, 'REJECT')}>Reject</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
