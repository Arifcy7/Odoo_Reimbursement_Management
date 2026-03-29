import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function ManagerApprovalsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async (searchValue = '') => {
    try {
      setLoading(true);
      const query = searchValue ? `?search=${encodeURIComponent(searchValue)}` : '';
      const response = await apiClient.get(`/approvals/pending${query}`);
      setItems(response.data || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch pending approvals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <DashboardLayout title="Approval Queue">
      <div className="contentCard">
        <div className="cardHeader">
          <h2>Pending Approvals</h2>
          <div className="actions">
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search employee/category"
            />
            <button className="button secondary" onClick={() => loadData(search)}>Search</button>
          </div>
        </div>

        {loading ? <p className="loading">Loading approvals...</p> : null}
        {error ? <div className="errorAlert">{error}</div> : null}

        {!loading && !items.length ? <p className="empty">No pending approvals.</p> : null}

        {!!items.length && (
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Amount</th>
                  <th>Category</th>
                  <th>Current Step</th>
                  <th>Step</th>
                  <th>Date</th>
                  <th>Actionable</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.approval_id}>
                    <td>{item.employee_name}</td>
                    <td>
                      {item.amount.toFixed(2)} {item.submitted_currency}
                      <div style={{ fontSize: '0.75rem', color: '#666' }}>
                        {item.converted_amount.toFixed(2)} {item.base_currency}
                      </div>
                    </td>
                    <td>{item.category}</td>
                    <td>{item.current_step_order || '-'}</td>
                    <td>{item.step_order}</td>
                    <td>{new Date(item.expense_date).toLocaleDateString()}</td>
                    <td>
                      <span className={`badge ${item.actionable ? 'approved' : 'pending'}`}>
                        {item.actionable ? 'YES' : 'NO'}
                      </span>
                    </td>
                    <td>
                      <button
                        className="button small secondary"
                        disabled={!item.actionable}
                        onClick={() => navigate(`/manager/approvals/${item.expense_id}`)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
