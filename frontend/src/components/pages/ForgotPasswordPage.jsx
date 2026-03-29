import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../shared/BrandMark';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  
  const [email, setEmail] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // This would call an API endpoint to send a password reset email
      // For now, we'll simulate the request
      await new Promise(resolve => setTimeout(resolve, 1000));
      setIsSubmitted(true);
    } catch (err) {
      setError(err.message || 'Failed to send reset email. Please try again.');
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
            <h1>Reset Password</h1>
            <p>We'll help you get back into your account</p>
          </header>

          {!isSubmitted ? (
            <form onSubmit={handleSubmit} className="authForm">
              <div className="formGroup">
                <label htmlFor="email">Email Address</label>
                <p className="fieldDescription">
                  Enter the email address associated with your account, and we'll send you a link to reset your password.
                </p>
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

              {error && <div className="errorAlert">{error}</div>}

              <button
                type="submit"
                className="button primary full"
                disabled={isLoading}
              >
                {isLoading ? 'Sending...' : 'Send Reset Link'}
              </button>

              <div className="formFooter">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="link"
                >
                  Back to Login
                </button>
              </div>
            </form>
          ) : (
            <div className="successMessage">
              <div className="successIcon">✓</div>
              <h2>Check Your Email</h2>
              <p>
                We've sent a password reset link to <strong>{email}</strong>. 
                Check your inbox and click the link to create a new password.
              </p>
              <p className="muted">
                If you don't see the email, check your spam folder or try again.
              </p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="button primary full"
              >
                Back to Login
              </button>
            </div>
          )}
        </div>

        <aside className="authSideBar">
          <h2>Password Reset</h2>
          <p>
            Don't worry! Password resets are quick and secure. Follow the steps in the email we send you to regain access to your account.
          </p>
          <ul>
            <li>Check your email inbox</li>
            <li>Click the reset link</li>
            <li>Create a new password</li>
            <li>Log in with new credentials</li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
