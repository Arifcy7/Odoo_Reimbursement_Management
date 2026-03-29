import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../shared/BrandMark';

export function LandingPage() {
  const navigate = useNavigate();

  return (
    <section className="landingPage">
      <div className="landingBackdrop" aria-hidden="true" />

      <header className="landingHeader">
        <nav className="landingContainer landingNav">
          <BrandMark />
          <div className="navLinks">
            <button className="navLink" onClick={() => navigate('/login')}>Admin Login</button>
            <button className="navLink" onClick={() => navigate('/user-login')}>Employee Login</button>
            <button className="navLink secondary" onClick={() => navigate('/signup')}>Create Workspace</button>
          </div>
        </nav>
      </header>

      <main className="landingMain">
        <div className="landingContainer landingHero">
          <div className="heroContent">
            <p className="heroEyebrow">Built for finance teams that scale</p>
            <h1 className="heroTitle">
              Reimbursements with
              <span> audit-grade control</span>
            </h1>
            <p className="heroSubtitle">
              Automate submissions, route approvals by policy, and keep every decision traceable. One system for employees, managers, and admins.
            </p>

            <div className="heroCtaRow">
              <button className="button" onClick={() => navigate('/signup')}>
                Start Free Setup
              </button>
              <button className="button secondary" onClick={() => navigate('/employee-login')}>
                Continue as Employee
              </button>
            </div>
          </div>

          <div className="heroIllustration">
            <svg viewBox="0 0 460 420" xmlns="http://www.w3.org/2000/svg" className="illustrationSvg" role="img" aria-label="Reimbursement workflow preview">
              <defs>
                <linearGradient id="heroPanel" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: '#fff8ef', stopOpacity: 1 }} />
                  <stop offset="100%" style={{ stopColor: '#f1dfcd', stopOpacity: 1 }} />
                </linearGradient>
                <linearGradient id="heroAccent" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" style={{ stopColor: '#b54f34', stopOpacity: 1 }} />
                  <stop offset="100%" style={{ stopColor: '#7f301d', stopOpacity: 1 }} />
                </linearGradient>
              </defs>
              <rect x="10" y="10" width="440" height="400" rx="28" fill="url(#heroPanel)" />
              <rect x="42" y="46" width="376" height="62" rx="14" fill="#ffffff" />
              <rect x="60" y="66" width="132" height="12" rx="6" fill="#d5b89f" />
              <rect x="306" y="62" width="92" height="28" rx="14" fill="url(#heroAccent)" />

              <rect x="42" y="128" width="376" height="246" rx="20" fill="#fffdf9" />
              <rect x="64" y="154" width="176" height="86" rx="14" fill="#f8ede2" />
              <rect x="82" y="176" width="98" height="10" rx="5" fill="#cdaa8f" />
              <rect x="82" y="196" width="136" height="10" rx="5" fill="#dcc3ad" />

              <rect x="258" y="154" width="138" height="32" rx="10" fill="#f8ede2" />
              <rect x="272" y="166" width="70" height="8" rx="4" fill="#cfb39a" />
              <rect x="258" y="198" width="138" height="32" rx="10" fill="#f8ede2" />
              <rect x="272" y="210" width="93" height="8" rx="4" fill="#cfb39a" />
              <rect x="258" y="242" width="138" height="32" rx="10" fill="#f8ede2" />
              <rect x="272" y="254" width="58" height="8" rx="4" fill="#cfb39a" />

              <path d="M230 286 L252 306 L292 266" stroke="url(#heroAccent)" strokeWidth="10" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="364" cy="326" r="24" fill="url(#heroAccent)" opacity="0.16" />
              <circle cx="84" cy="334" r="32" fill="#b54f34" opacity="0.1" />
            </svg>
          </div>
        </div>

        <div className="landingContainer landingInfoStrip">
          <div className="heroStats">
            <div className="statCard">
              <p className="statValue">3.2x</p>
              <p className="statLabel">Faster approvals</p>
            </div>
            <div className="statCard">
              <p className="statValue">99.9%</p>
              <p className="statLabel">Workflow uptime</p>
            </div>
            <div className="statCard">
              <p className="statValue">100%</p>
              <p className="statLabel">Action traceability</p>
            </div>
          </div>

          <div className="trustStrip" aria-label="Trusted by teams">
            <span>FinOps Teams</span>
            <span>Global Startups</span>
            <span>Distributed Enterprises</span>
          </div>

          <div className="heroFeatures">
            <div className="featureCard">
              <div className="featureIcon">EMPLOYEE</div>
              <h3>For Employees</h3>
              <p>Submit receipts quickly, review OCR before sending, and track every approval step in real time.</p>
              <button className="button" onClick={() => navigate('/employee-login')}>
                Employee Login
              </button>
            </div>

            <div className="featureCard">
              <div className="featureIcon">MANAGER</div>
              <h3>For Managers</h3>
              <p>Approve only actionable requests at your step and enforce policy without bottlenecks or guesswork.</p>
              <button className="button" onClick={() => navigate('/login')}>
                Manager Portal
              </button>
            </div>

            <div className="featureCard">
              <div className="featureIcon">ADMIN</div>
              <h3>For Admins</h3>
              <p>Design approval rules, manage users, and audit overrides with full visibility across the company.</p>
              <button className="button" onClick={() => navigate('/login')}>
                Admin Dashboard
              </button>
            </div>
          </div>

          <div className="processFlow">
            <div className="processItem">
              <p className="processIndex">01</p>
              <p className="processText">Submit expense with receipt</p>
            </div>
            <div className="processItem">
              <p className="processIndex">02</p>
              <p className="processText">Auto-route by approval rules</p>
            </div>
            <div className="processItem">
              <p className="processIndex">03</p>
              <p className="processText">Track final payout status</p>
            </div>
          </div>
        </div>
      </main>

      <footer className="landingFooter">
        <div className="landingContainer landingFooterInner">
          <p>&copy; 2026 Reimburze. Built for modern reimbursement operations.</p>
          <p>Policy automation, approval intelligence, and full auditability.</p>
        </div>
      </footer>
    </section>
  );
}
