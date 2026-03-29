import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

const DEFAULT_FORM = {
  amount: '',
  currency: 'USD',
  category: 'Travel',
  description: '',
  date: new Date().toISOString().slice(0, 10),
};

export function ExpenseSubmitPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(DEFAULT_FORM);
  const [receiptFile, setReceiptFile] = useState(null);
  const [ocrPreview, setOcrPreview] = useState(null);
  const [conversion, setConversion] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const canSubmit = useMemo(() => {
    return form.amount && form.currency && form.category && form.date && !loading;
  }, [form, loading]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const expenseRes = await apiClient.post('/expenses', {
        amount: Number(form.amount),
        currency: form.currency,
        category: form.category,
        description: form.description,
        date: form.date,
      });

      setConversion(expenseRes.data?.conversion || null);

      if (receiptFile) {
        const payload = new FormData();
        payload.append('file', receiptFile);
        const receiptRes = await apiClient.post(
          `/expenses/${expenseRes.data.expense_id}/receipt`,
          payload,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
          }
        );

        setOcrPreview(receiptRes.data?.ocr_data || null);
      }

      setSuccess('Expense submitted successfully');
      setForm(DEFAULT_FORM);
      setReceiptFile(null);

      setTimeout(() => {
        navigate('/employee/expenses');
      }, 800);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit expense');
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout title="Submit Expense">
      <div className="contentCard" style={{ maxWidth: '720px' }}>
        <form onSubmit={handleSubmit} className="authForm">
          <div className="formRow">
            <div className="formGroup">
              <label htmlFor="amount">Amount</label>
              <input
                id="amount"
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={handleChange}
                required
              />
            </div>
            <div className="formGroup">
              <label htmlFor="currency">Currency</label>
              <input
                id="currency"
                name="currency"
                value={form.currency}
                onChange={handleChange}
                maxLength={3}
                required
              />
            </div>
          </div>

          <div className="formRow">
            <div className="formGroup">
              <label htmlFor="category">Category</label>
              <select id="category" name="category" value={form.category} onChange={handleChange}>
                <option>Travel</option>
                <option>Meals</option>
                <option>Office</option>
                <option>Software</option>
                <option>Training</option>
                <option>Other</option>
              </select>
            </div>
            <div className="formGroup">
              <label htmlFor="date">Expense Date</label>
              <input
                id="date"
                name="date"
                type="date"
                value={form.date}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="formGroup">
            <label htmlFor="description">Description</label>
            <input
              id="description"
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Taxi from airport to client site"
            />
          </div>

          <div className="formGroup">
            <label htmlFor="receipt">Receipt (OCR supported)</label>
            <input
              id="receipt"
              type="file"
              accept="image/*,.pdf"
              onChange={(event) => setReceiptFile(event.target.files?.[0] || null)}
            />
          </div>

          {conversion && (
            <div className="fieldDescription">
              Currency conversion: {conversion.conversionSource || 'UNKNOWN'}
            </div>
          )}

          {ocrPreview && (
            <div className="panelCard">
              <h3>OCR Preview</h3>
              <p>Merchant: {ocrPreview.merchant}</p>
              <p>Amount: {ocrPreview.amount}</p>
              <p>Date: {ocrPreview.date}</p>
            </div>
          )}

          {error ? <div className="errorAlert">{error}</div> : null}
          {success ? <div className="badge approved">{success}</div> : null}

          <div className="actions">
            <button type="submit" className="button primary" disabled={!canSubmit}>
              {loading ? 'Submitting...' : 'Submit Expense'}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => navigate('/employee/expenses')}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
