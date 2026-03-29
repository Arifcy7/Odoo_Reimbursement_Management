import { useEffect, useState } from 'react';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function AdminRulesPage() {
  const [rules, setRules] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({
    name: '',
    category: '',
    strategy: 'SEQUENTIAL',
    min_approval_percentage: '',
    is_manager_approver: true,
  });
  const [selectedRuleId, setSelectedRuleId] = useState('');
  const [approver, setApprover] = useState({ user_id: '', step_order: 1, is_required: true });
  const [conditional, setConditional] = useState({ type: 'SPECIFIC_APPROVER', approver_id: '', threshold_percent: '' });
  const [error, setError] = useState('');

  const loadData = async () => {
    const [rulesRes, usersRes] = await Promise.all([apiClient.get('/rules'), apiClient.get('/users')]);
    setRules(rulesRes.data || []);
    setUsers(usersRes.data || []);
  };

  useEffect(() => {
    loadData().catch((err) => setError(err.response?.data?.error || 'Failed to load rules')); 
  }, []);

  const createRule = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await apiClient.post('/rules', {
        ...form,
        min_approval_percentage:
          form.min_approval_percentage === '' ? null : Number(form.min_approval_percentage),
      });
      setForm({
        name: '',
        category: '',
        strategy: 'SEQUENTIAL',
        min_approval_percentage: '',
        is_manager_approver: true,
      });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create rule');
    }
  };

  const addApprover = async (event) => {
    event.preventDefault();
    if (!selectedRuleId) {
      setError('Select a rule first');
      return;
    }

    const targetRule = rules.find((item) => item.id === selectedRuleId);
    const nextApprovers = [
      ...(targetRule?.approvers || []).map((item) => ({
        user_id: item.user_id,
        step_order: item.step_order,
        is_required: item.is_required,
      })),
      {
        user_id: approver.user_id,
        step_order: Number(approver.step_order),
        is_required: Boolean(approver.is_required),
      },
    ];

    try {
      await apiClient.post(`/rules/${selectedRuleId}/approvers`, { approvers: nextApprovers });
      setApprover({ user_id: '', step_order: 1, is_required: true });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to configure approvers');
    }
  };

  const addConditional = async (event) => {
    event.preventDefault();
    if (!selectedRuleId) {
      setError('Select a rule first');
      return;
    }

    try {
      await apiClient.post(`/rules/${selectedRuleId}/conditional`, {
        ...conditional,
        threshold_percent:
          conditional.threshold_percent === '' ? null : Number(conditional.threshold_percent),
      });
      setConditional({ type: 'SPECIFIC_APPROVER', approver_id: '', threshold_percent: '' });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to configure conditional rule');
    }
  };

  return (
    <DashboardLayout title="Approval Rules">
      <div className="dashboardGrid">
        {error ? <div className="errorAlert">{error}</div> : null}

        <div className="panelRow twoCol">
          <div className="panelCard">
            <h3>Create Rule</h3>
            <form className="authForm" onSubmit={createRule}>
              <input className="input" value={form.name} placeholder="Rule name" onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} required />
              <input className="input" value={form.category} placeholder="Category or blank" onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))} />
              <select className="input" value={form.strategy} onChange={(event) => setForm((prev) => ({ ...prev, strategy: event.target.value }))}>
                <option value="SEQUENTIAL">SEQUENTIAL</option>
                <option value="PERCENTAGE">PERCENTAGE</option>
                <option value="SPECIFIC_APPROVER">SPECIFIC_APPROVER</option>
                <option value="HYBRID">HYBRID</option>
              </select>
              <input className="input" type="number" min="1" max="100" value={form.min_approval_percentage} placeholder="Min approval %" onChange={(event) => setForm((prev) => ({ ...prev, min_approval_percentage: event.target.value }))} />
              <label className="fieldDescription">
                <input type="checkbox" checked={form.is_manager_approver} onChange={(event) => setForm((prev) => ({ ...prev, is_manager_approver: event.target.checked }))} /> Include manager as step 1
              </label>
              <button className="button" type="submit">Create Rule</button>
            </form>
          </div>

          <div className="panelCard">
            <h3>Rule Configuration</h3>
            <select className="input" value={selectedRuleId} onChange={(event) => setSelectedRuleId(event.target.value)}>
              <option value="">Select rule</option>
              {rules.map((rule) => (
                <option key={rule.id} value={rule.id}>{rule.name}</option>
              ))}
            </select>

            <form className="authForm" onSubmit={addApprover}>
              <h4>Add Step Approver</h4>
              <select className="input" value={approver.user_id} onChange={(event) => setApprover((prev) => ({ ...prev, user_id: event.target.value }))} required>
                <option value="">Approver</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>{user.name} ({user.role})</option>
                ))}
              </select>
              <input className="input" type="number" min="1" value={approver.step_order} onChange={(event) => setApprover((prev) => ({ ...prev, step_order: event.target.value }))} />
              <label className="fieldDescription">
                <input type="checkbox" checked={approver.is_required} onChange={(event) => setApprover((prev) => ({ ...prev, is_required: event.target.checked }))} /> Required approver
              </label>
              <button className="button secondary" type="submit">Save Approvers</button>
            </form>

            <form className="authForm" onSubmit={addConditional}>
              <h4>Add Conditional Logic</h4>
              <select className="input" value={conditional.type} onChange={(event) => setConditional((prev) => ({ ...prev, type: event.target.value }))}>
                <option value="SPECIFIC_APPROVER">SPECIFIC_APPROVER</option>
                <option value="PERCENTAGE">PERCENTAGE</option>
              </select>
              <select className="input" value={conditional.approver_id} onChange={(event) => setConditional((prev) => ({ ...prev, approver_id: event.target.value }))}>
                <option value="">Approver (for specific type)</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>{user.name}</option>
                ))}
              </select>
              <input className="input" type="number" min="1" max="100" value={conditional.threshold_percent} placeholder="Threshold % (for percentage type)" onChange={(event) => setConditional((prev) => ({ ...prev, threshold_percent: event.target.value }))} />
              <button className="button secondary" type="submit">Add Conditional</button>
            </form>
          </div>
        </div>

        <div className="contentCard">
          <h2>Current Rules</h2>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Strategy</th>
                  <th>Min %</th>
                  <th>Approvers</th>
                  <th>Conditionals</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <td>{rule.name}</td>
                    <td>{rule.category || 'ALL'}</td>
                    <td>{rule.strategy}</td>
                    <td>{rule.min_approval_percentage || '-'}</td>
                    <td>{(rule.approvers || []).map((item) => `${item.user_name} (S${item.step_order})`).join(', ') || '-'}</td>
                    <td>{(rule.conditional_approvers || []).map((item) => item.type).join(', ') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
