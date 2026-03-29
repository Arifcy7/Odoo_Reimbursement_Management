import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../shared/BrandMark';

export function EmployeeLoginPage() {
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
            <h1>Employee Login</h1>
            <p>Submit and track your reimbursement requests</p>
          </header>

          <form onSubmit={handleSubmit} className="authForm">
            <div className="formGroup">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@company.com"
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
            New to Reimburze? <button
              type="button"
              onClick={() => navigate('/signup')}
              className="link bold"
            >
              Create account
            </button>
          </div>
        </div>

        <aside className="authSideBar">
          <h2>Employee Portal</h2>
          <p>
            Access your personal expense dashboard to submit new reimbursement requests and track the status of previous submissions.
          </p>
          <ul>
            <li>Submit expense reports</li>
            <li>Upload receipts via OCR</li>
            <li>Track approval status</li>
            <li>Manage your profile</li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
