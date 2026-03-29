import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function ApprovalDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [expense, setExpense] = useState(null);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchExpense = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get(`/expenses/${id}`);
      setExpense(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch approval detail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpense();
  }, [id]);

  const submitAction = async (action) => {
    try {
      setSaving(true);
      setError('');
      await apiClient.post(`/approvals/${id}/action`, {
        action,
        comment,
      });
      navigate('/manager/approvals');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to process approval action');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Approval Detail">
      <div className="dashboardGrid">
        <div className="contentCard">
          {loading ? <p className="loading">Loading detail...</p> : null}
          {error ? <div className="errorAlert">{error}</div> : null}

          {expense ? (
            <>
              <h2 style={{ marginTop: 0 }}>{expense.category}</h2>
              <p>{expense.description || '-'}</p>
              <p>
                Amount: {expense.amount} {expense.submitted_currency} (
                {expense.converted_amount} {expense.base_currency})
              </p>
              <p>
                Status: <span className={`badge ${String(expense.status_badge || expense.status).toLowerCase()}`}>{expense.status_badge || expense.status}</span>
              </p>
              <p>
                Progress: {expense.approval_context?.approved_count || 0}/{expense.approval_context?.total_approvers || 0} ({expense.approval_context?.approval_progress_percent || 0}%)
              </p>
              <p>
                Current Step: {expense.approval_context?.current_step_order || '-'}
              </p>
              <p>
                Pending Approvers: {(expense.approval_context?.pending_approvers || []).map((item) => item.approver_name).join(', ') || '-'}
              </p>
              <p>
                Can I act now: {expense.approval_context?.can_current_user_act ? 'Yes' : 'No'}
              </p>

              <div className="panelCard" style={{ marginTop: '1rem' }}>
                <h3>Timeline</h3>
                <div className="tableWrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Step</th>
                        <th>Approver</th>
                        <th>Status</th>
                        <th>Comment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(expense.timeline || []).map((row) => (
                        <tr key={row.id}>
                          <td>{row.step_order}</td>
                          <td>{row.approver_name}{row.is_current ? ' (Current)' : ''}</td>
                          <td><span className={`badge ${String(row.status).toLowerCase()}`}>{row.status}</span></td>
                          <td>{row.comment || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="formGroup" style={{ marginTop: '1rem' }}>
                <label htmlFor="comment">Comment</label>
                <input
                  id="comment"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Optional note"
                />
              </div>

              <div className="actions" style={{ marginTop: '1rem' }}>
                <button className="button small approve" disabled={saving || !expense.approval_context?.can_current_user_act} onClick={() => submitAction('APPROVE')}>
                  Approve
                </button>
                <button className="button small reject" disabled={saving || !expense.approval_context?.can_current_user_act} onClick={() => submitAction('REJECT')}>
                  Reject
                </button>
                <button className="button small secondary" onClick={() => navigate('/manager/approvals')}>
                  Back
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </DashboardLayout>
  );
}
