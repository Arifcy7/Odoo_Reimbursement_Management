import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../shared/BrandMark';

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <section className="notFoundPage">
      <div className="notFoundContainer">
        <div className="notFoundContent">
          <BrandMark size="small" />
          
          <h1 className="errorCode">404</h1>
          <h2 className="errorTitle">Page Not Found</h2>
          <p className="errorDescription">
            The page you're looking for doesn't exist or has been moved.
          </p>

          <div className="suggestedPages">
            <h3>Suggested Pages:</h3>
            <ul>
              <li>
                <button onClick={() => navigate('/')} className="link">
                  Home
                </button>
              </li>
              <li>
                <button onClick={() => navigate('/login')} className="link">
                  Admin Login
                </button>
              </li>
              <li>
                <button onClick={() => navigate('/employee-login')} className="link">
                  Employee Login
                </button>
              </li>
              <li>
                <button onClick={() => navigate('/signup')} className="link">
                  Sign Up
                </button>
              </li>
            </ul>
          </div>

          <button onClick={() => navigate('/')} className="button primary">
            Go to Home
          </button>
        </div>

        <aside className="notFoundIllustration">
          <svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="notFoundGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#b54f34', stopOpacity: 0.2 }} />
                <stop offset="100%" style={{ stopColor: '#92513b', stopOpacity: 0.1 }} />
              </linearGradient>
            </defs>
            <rect width="400" height="400" fill="url(#notFoundGrad)" rx="20" />
            <circle cx="200" cy="150" r="80" fill="none" stroke="#b54f34" strokeWidth="3" opacity="0.3" />
            <text x="200" y="170" fontSize="60" fontWeight="bold" textAnchor="middle" fill="#b54f34" opacity="0.3">
              404
            </text>
          </svg>
        </aside>
      </div>
    </section>
  );
}
