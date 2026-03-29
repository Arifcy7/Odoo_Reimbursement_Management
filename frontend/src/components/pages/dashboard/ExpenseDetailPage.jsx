import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

function resolveReceiptUrl(fileUrl) {
  if (!fileUrl) {
    return '';
  }

  if (/^https?:\/\//i.test(fileUrl)) {
    return fileUrl;
  }

  if (fileUrl.startsWith('/')) {
    return `${API_ORIGIN}${fileUrl}`;
  }

  return `${API_ORIGIN}/${fileUrl}`;
}

export function ExpenseDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [expense, setExpense] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receiptPreviewError, setReceiptPreviewError] = useState(false);

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        setLoading(true);
        setReceiptPreviewError(false);
        const response = await apiClient.get(`/expenses/${id}`);
        setExpense(response.data);
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to load expense detail');
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [id]);

  return (
    <DashboardLayout title="Expense Detail">
      <div className="dashboardGrid">
        <div className="contentCard">
          {loading ? <p className="loading">Loading detail...</p> : null}
          {error ? <div className="errorAlert">{error}</div> : null}

          {expense ? (
            <>
              <div className="panelRow twoCol">
                <div className="panelCard">
                  <h3>Summary</h3>
                  <p>Status: <span className={`badge ${(expense.status_badge || expense.status).toLowerCase()}`}>{expense.status_badge || expense.status}</span></p>
                  <p>Category: {expense.category}</p>
                  <p>Description: {expense.description || '-'}</p>
                  <p>Date: {new Date(expense.expense_date).toLocaleDateString()}</p>
                  <p>Current Step: {expense.approval_context?.current_step_order || '-'}</p>
                  <p>
                    Pending Approvers: {(expense.approval_context?.pending_approvers || []).map((item) => item.approver_name).join(', ') || '-'}
                  </p>
                </div>

                <div className="panelCard">
                  <h3>Currency</h3>
                  <p>Submitted: {expense.amount} {expense.submitted_currency}</p>
                  <p>Base: {expense.converted_amount} {expense.base_currency}</p>
                  <p>Exchange Rate: {expense.exchange_rate || 'fallback'}</p>
                  <p>
                    Approval Progress: {expense.approval_context?.approved_count || 0}/{expense.approval_context?.total_approvers || 0} ({expense.approval_context?.approval_progress_percent || 0}%)
                  </p>
                  <div style={{ background: '#eee', borderRadius: 999, height: 10, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${expense.approval_context?.approval_progress_percent || 0}%`,
                        background: '#10b981',
                        height: '100%',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="panelCard" style={{ marginTop: '1rem' }}>
                <h3>Rule Debug</h3>
                <p>Rule ID: {expense.rule_debug?.rule_id || 'none'}</p>
                <p>Reason: {expense.rule_debug?.reason || '-'}</p>
              </div>

              <div className="panelCard" style={{ marginTop: '1rem' }}>
                <h3>Approval Timeline</h3>
                <div className="tableWrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Step</th>
                        <th>Approver</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Comment</th>
                        <th>Acted At</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(expense.timeline || []).map((item) => (
                        <tr key={item.id}>
                          <td>{item.step_order}</td>
                          <td>{item.approver_name}{item.is_current ? ' (Current)' : ''}</td>
                          <td>{item.approver_role}</td>
                          <td><span className={`badge ${String(item.status).toLowerCase()}`}>{item.status}</span></td>
                          <td>{item.comment || '-'}</td>
                          <td>{item.acted_at ? new Date(item.acted_at).toLocaleString() : '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panelCard" style={{ marginTop: '1rem' }}>
                <h3>Audit Trail</h3>
                <div className="tableWrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Action</th>
                        <th>Performed By</th>
                        <th>When</th>
                        <th>Metadata</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(expense.audit_trail || []).map((log) => (
                        <tr key={log.id}>
                          <td>{log.action}</td>
                          <td>{log.performed_by || '-'}</td>
                          <td>{log.timestamp ? new Date(log.timestamp).toLocaleString() : '-'}</td>
                          <td>
                            <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                              {JSON.stringify(log.metadata || {}, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panelCard" style={{ marginTop: '1rem' }}>
                <h3>OCR Receipt</h3>
                {expense.receipt ? (
                  <>
                    <p>
                      Receipt File:{' '}
                      <a href={resolveReceiptUrl(expense.receipt.file_url)} target="_blank" rel="noreferrer">
                        Open receipt
                      </a>
                    </p>
                    {!receiptPreviewError ? (
                      <img
                        src={resolveReceiptUrl(expense.receipt.file_url)}
                        alt="Uploaded expense receipt"
                        onError={() => setReceiptPreviewError(true)}
                        style={{
                          width: '100%',
                          maxWidth: 420,
                          borderRadius: 10,
                          margin: '0.5rem 0 1rem',
                          border: '1px solid #e5e7eb',
                        }}
                      />
                    ) : (
                      <p>Preview unavailable. Use the receipt link above.</p>
                    )}
                    <p>Merchant: {expense.receipt.ocr_merchant || '-'}</p>
                    <p>Detected Amount: {expense.receipt.ocr_amount || '-'}</p>
                    <p>Detected Date: {expense.receipt.ocr_date ? new Date(expense.receipt.ocr_date).toLocaleDateString() : '-'}</p>
                  </>
                ) : (
                  <p>No receipt uploaded.</p>
                )}
              </div>
            </>
          ) : null}

          <div className="actions" style={{ marginTop: '1rem' }}>
            <button className="button secondary" onClick={() => navigate(-1)}>Back</button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
