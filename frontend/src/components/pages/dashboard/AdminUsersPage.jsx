import { useEffect, useState } from 'react';
import { apiClient } from '../../../services/apiClient';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState({ name: '', email: '', role: 'EMPLOYEE', manager_id: '' });
  const [assignment, setAssignment] = useState({ user_id: '', manager_id: '' });
  const [error, setError] = useState('');

  const loadUsers = async () => {
    const response = await apiClient.get('/users');
    setUsers(response.data || []);
  };

  useEffect(() => {
    loadUsers().catch((err) => setError(err.response?.data?.error || 'Failed to fetch users'));
  }, []);

  const createUser = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await apiClient.post('/users', {
        ...newUser,
        manager_id: newUser.manager_id || null,
      });
      setNewUser({ name: '', email: '', role: 'EMPLOYEE', manager_id: '' });
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create user');
    }
  };

  const assignManager = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await apiClient.patch(`/users/${assignment.user_id}/manager`, {
        manager_id: assignment.manager_id,
      });
      setAssignment({ user_id: '', manager_id: '' });
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to assign manager');
    }
  };

  const managerOptions = users.filter((item) => item.role === 'MANAGER' || item.role === 'ADMIN');

  return (
    <DashboardLayout title="User Management">
      <div className="dashboardGrid">
        {error ? <div className="errorAlert">{error}</div> : null}

        <div className="panelRow twoCol">
          <div className="panelCard">
            <h3>Create User</h3>
            <form className="authForm" onSubmit={createUser}>
              <input className="input" placeholder="Full Name" value={newUser.name} onChange={(event) => setNewUser((prev) => ({ ...prev, name: event.target.value }))} required />
              <input className="input" placeholder="Email" type="email" value={newUser.email} onChange={(event) => setNewUser((prev) => ({ ...prev, email: event.target.value }))} required />
              <select className="input" value={newUser.role} onChange={(event) => setNewUser((prev) => ({ ...prev, role: event.target.value }))}>
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="MANAGER">MANAGER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <select className="input" value={newUser.manager_id} onChange={(event) => setNewUser((prev) => ({ ...prev, manager_id: event.target.value }))}>
                <option value="">No Manager</option>
                {managerOptions.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <button className="button" type="submit">Create</button>
            </form>
          </div>

          <div className="panelCard">
            <h3>Assign Manager</h3>
            <form className="authForm" onSubmit={assignManager}>
              <select className="input" value={assignment.user_id} onChange={(event) => setAssignment((prev) => ({ ...prev, user_id: event.target.value }))} required>
                <option value="">Select employee</option>
                {users.filter((item) => item.role !== 'ADMIN').map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <select className="input" value={assignment.manager_id} onChange={(event) => setAssignment((prev) => ({ ...prev, manager_id: event.target.value }))} required>
                <option value="">Select manager</option>
                {managerOptions.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
              <button className="button" type="submit">Assign</button>
            </form>
          </div>
        </div>

        <div className="contentCard">
          <h2>Company Users</h2>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Manager</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.email}</td>
                    <td><span className={`badge ${item.role === 'APPROVED' ? 'approved' : 'pending'}`}>{item.role}</span></td>
                    <td>{item.manager_name || '-'}</td>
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
