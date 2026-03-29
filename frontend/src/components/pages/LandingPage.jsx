import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../shared/BrandMark';

export function LandingPage() {
  const navigate = useNavigate();

  return (
    <section className="landingPage">
      <nav className="landingNav">
        <BrandMark />
        <div className="navLinks">
          <button className="navLink" onClick={() => navigate('/login')}>Admin Login</button>
          <button className="navLink" onClick={() => navigate('/user-login')}>Employee Login</button>
          <button className="navLink secondary" onClick={() => navigate('/signup')}>Sign Up</button>
        </div>
      </nav>

      <main className="landingHero">
        <div className="heroContent">
          <h1 className="heroTitle">
            Reimbursement Made <span>Simple</span>
          </h1>
          <p className="heroSubtitle">
            Streamline your expense management. Submit, review, and approve reimbursements with uncompromising precision and speed.
          </p>

          <div className="heroFeatures">
            <div className="featureCard">
              <div className="featureIcon">📝</div>
              <h3>For Employees</h3>
              <p>Submit expenses effortlessly with receipt OCR, track approvals in real-time, and get paid faster.</p>
              <button className="button" onClick={() => navigate('/employee-login')}>
                Employee Login
              </button>
            </div>

            <div className="featureCard">
              <div className="featureIcon">✓</div>
              <h3>For Managers</h3>
              <p>Review and approve pending expenses with intelligent workflow routing and approval chains.</p>
              <button className="button" onClick={() => navigate('/login')}>
                Manager Portal
              </button>
            </div>

            <div className="featureCard">
              <div className="featureIcon">⚙️</div>
              <h3>For Admins</h3>
              <p>Configure approval rules, manage users and currencies, and maintain full oversight of all reimbursements.</p>
              <button className="button" onClick={() => navigate('/login')}>
                Admin Dashboard
              </button>
            </div>
          </div>
        </div>

        <div className="heroIllustration">
          <svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg" className="illustrationSvg">
            <defs>
              <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style={{ stopColor: '#b54f34', stopOpacity: 0.3 }} />
                <stop offset="100%" style={{ stopColor: '#92513b', stopOpacity: 0.1 }} />
              </linearGradient>
            </defs>
            <rect width="400" height="400" fill="url(#grad1)" rx="20" />
            <circle cx="200" cy="120" r="60" fill="#b54f34" opacity="0.2" />
            <rect x="140" y="200" width="120" height="100" rx="10" fill="#b54f34" opacity="0.15" />
            <circle cx="80" cy="300" r="40" fill="#b54f34" opacity="0.1" />
            <circle cx="320" cy="280" r="50" fill="#b54f34" opacity="0.12" />
          </svg>
        </div>
      </main>

      <footer className="landingFooter">
        <p>&copy; 2026 Reimburze. Reimbursement Management Excellence.</p>
      </footer>
    </section>
  );
}
