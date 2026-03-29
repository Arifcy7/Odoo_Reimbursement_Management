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
  const [ocrDraft, setOcrDraft] = useState({ merchant: '', amount: '', date: '', confidence: '' });
  const [previewingOcr, setPreviewingOcr] = useState(false);
  const [conversion, setConversion] = useState(null);
  const [ruleDebug, setRuleDebug] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  const canSubmit = useMemo(() => {
    return form.amount && form.currency && form.category && form.date && !loading;
  }, [form, loading]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleOcrDraftChange = (event) => {
    const { name, value } = event.target;
    setOcrDraft((prev) => ({ ...prev, [name]: value }));
  };

  const handleReceiptFileChange = async (event) => {
    const file = event.target.files?.[0] || null;
    setReceiptFile(file);
    setOcrPreview(null);
    setOcrDraft({ merchant: '', amount: '', date: '', confidence: '' });

    if (!file) {
      return;
    }

    try {
      setPreviewingOcr(true);
      const payload = new FormData();
      payload.append('file', file);
      const response = await apiClient.post('/ocr/preview', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const ocr = response.data?.ocr_data || null;
      setOcrPreview(ocr);
      setOcrDraft({
        merchant: ocr?.merchant || '',
        amount: ocr?.amount == null ? '' : String(ocr.amount),
        date: ocr?.date || '',
        confidence: ocr?.confidence == null ? '' : String(ocr.confidence),
      });

      if (!form.description && ocr?.merchant) {
        setForm((prev) => ({
          ...prev,
          description: `Receipt: ${ocr.merchant}`,
        }));
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to preview OCR');
    } finally {
      setPreviewingOcr(false);
    }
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
      setRuleDebug(expenseRes.data?.rule_debug || null);

      if (receiptFile) {
        const payload = new FormData();
        payload.append('file', receiptFile);
        payload.append(
          'ocr_override',
          JSON.stringify({
            merchant: ocrDraft.merchant || undefined,
            amount: ocrDraft.amount === '' ? undefined : Number(ocrDraft.amount),
            date: ocrDraft.date || undefined,
            confidence: ocrDraft.confidence === '' ? undefined : Number(ocrDraft.confidence),
          })
        );
        const receiptRes = await apiClient.post(
          `/expenses/${expenseRes.data.expense_id}/receipt`,
          payload,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
          }
        );

        setOcrPreview(receiptRes.data?.ocr_data || null);
        setOcrDraft({
          merchant: receiptRes.data?.ocr_data?.merchant || '',
          amount:
            receiptRes.data?.ocr_data?.amount == null
              ? ''
              : String(receiptRes.data.ocr_data.amount),
          date: receiptRes.data?.ocr_data?.date || '',
          confidence:
            receiptRes.data?.ocr_data?.confidence == null
              ? ''
              : String(receiptRes.data.ocr_data.confidence),
        });
      }

      setSuccess('Expense submitted successfully');
      setForm(DEFAULT_FORM);
      setReceiptFile(null);
      setRuleDebug(null);
      setOcrDraft({ merchant: '', amount: '', date: '', confidence: '' });

      setTimeout(() => {
        navigate('/employee/expenses');
      }, 800);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit expense');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDraft = async () => {
    setError('');
    setSuccess('');
    setSavingDraft(true);

    try {
      await apiClient.post('/expenses/draft', {
        amount: form.amount === '' ? 0 : Number(form.amount),
        currency: form.currency,
        category: form.category,
        description: form.description,
        date: form.date,
      });
      setSuccess('Draft saved successfully');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save draft');
    } finally {
      setSavingDraft(false);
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
              onChange={handleReceiptFileChange}
            />
          </div>

          {previewingOcr ? <p className="loading">Analyzing receipt via OCR preview...</p> : null}

          {conversion && (
            <div className="fieldDescription">
              Currency conversion: {conversion.conversionSource || 'UNKNOWN'}
            </div>
          )}

          {ruleDebug && (
            <div className="panelCard">
              <h3>Rule Debug</h3>
              <p>Rule ID: {ruleDebug.rule_id || 'none'}</p>
              <p>Reason: {ruleDebug.reason || '-'}</p>
            </div>
          )}

          {ocrPreview && (
            <div className="panelCard">
              <h3>OCR Preview</h3>
              <p style={{ marginTop: 0 }}>
                Confidence: {ocrDraft.confidence || ocrPreview.confidence || '-'}
              </p>
              <div className="formRow">
                <div className="formGroup">
                  <label htmlFor="ocrMerchant">Merchant</label>
                  <input
                    id="ocrMerchant"
                    name="merchant"
                    value={ocrDraft.merchant}
                    onChange={handleOcrDraftChange}
                  />
                </div>
                <div className="formGroup">
                  <label htmlFor="ocrAmount">Extracted Amount</label>
                  <input
                    id="ocrAmount"
                    name="amount"
                    type="number"
                    step="0.01"
                    value={ocrDraft.amount}
                    onChange={handleOcrDraftChange}
                  />
                </div>
              </div>
              <div className="formRow">
                <div className="formGroup">
                  <label htmlFor="ocrDate">Extracted Date</label>
                  <input
                    id="ocrDate"
                    name="date"
                    type="date"
                    value={ocrDraft.date}
                    onChange={handleOcrDraftChange}
                  />
                </div>
                <div className="formGroup">
                  <label htmlFor="ocrConfidence">Confidence</label>
                  <input
                    id="ocrConfidence"
                    name="confidence"
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={ocrDraft.confidence}
                    onChange={handleOcrDraftChange}
                  />
                </div>
              </div>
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
              disabled={savingDraft || loading}
              onClick={handleSaveDraft}
            >
              {savingDraft ? 'Saving Draft...' : 'Save Draft'}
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
