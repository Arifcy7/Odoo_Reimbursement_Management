import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../shared/BrandMark';

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const authUser = await login(email, password);
      if (authUser.role === 'ADMIN') {
        navigate('/admin/dashboard');
      } else if (authUser.role === 'MANAGER') {
        navigate('/manager/approvals');
      } else {
        navigate('/employee/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="authPage">
      <div className="authContainer">
        <div className="formWrapper">
          <header className="authHeader">
            <BrandMark size="small" />
            <h1>Admin Login</h1>
            <p>Access your administrative dashboard</p>
          </header>

          <form onSubmit={handleSubmit} className="authForm">
            <div className="formGroup">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                disabled={isLoading}
                required
              />
            </div>

            <div className="formGroup">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={isLoading}
                required
              />
            </div>

            {error && <div className="errorAlert">{error}</div>}

            <button
              type="submit"
              className="button primary full"
              disabled={isLoading}
            >
              {isLoading ? 'Logging in...' : 'Login'}
            </button>

            <div className="formFooter">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="link"
              >
                Back to Home
              </button>
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
                className="link"
              >
                Forgot Password?
              </button>
            </div>
          </form>

          <div className="authDivider">
            Don't have an account? <button
              type="button"
              onClick={() => navigate('/signup')}
              className="link bold"
            >
              Create one
            </button>
          </div>
        </div>

        <aside className="authSideBar">
          <h2>Welcome Back</h2>
          <p>
            Log in to manage reimbursement approvals, configure system settings, and oversee all expense operations.
          </p>
          <ul>
            <li>Review pending expenses</li>
            <li>Manage user accounts</li>
            <li>Configure approval rules</li>
            <li>Access detailed reports</li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
