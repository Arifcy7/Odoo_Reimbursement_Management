import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../shared/BrandMark';

export function SignUpPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    country: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [countries, setCountries] = useState([]);
  const [countriesLoading, setCountriesLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    const loadCountries = async () => {
      try {
        setCountriesLoading(true);
        const response = await fetch('https://restcountries.com/v3.1/all?fields=name', {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error('Failed to fetch countries');
        }

        const data = await response.json();
        const names = (Array.isArray(data) ? data : [])
          .map((item) => item?.name?.common)
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b));

        setCountries(names);
      } catch (_error) {
        setCountries([]);
      } finally {
        setCountriesLoading(false);
      }
    };

    loadCountries();

    return () => controller.abort();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setIsLoading(true);

    try {
      await register(formData);
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.');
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
            <h1>Create Account</h1>
            <p>Join Reimburze and start managing expenses</p>
          </header>

          <form onSubmit={handleSubmit} className="authForm">
            <div className="formRow">
              <div className="formGroup">
                <label htmlFor="firstName">First Name</label>
                <input
                  id="firstName"
                  type="text"
                  name="firstName"
                  value={formData.firstName}
                  onChange={handleChange}
                  placeholder="John"
                  disabled={isLoading}
                  required
                />
              </div>
              <div className="formGroup">
                <label htmlFor="lastName">Last Name</label>
                <input
                  id="lastName"
                  type="text"
                  name="lastName"
                  value={formData.lastName}
                  onChange={handleChange}
                  placeholder="Doe"
                  disabled={isLoading}
                  required
                />
              </div>
            </div>

            <div className="formGroup">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="john.doe@company.com"
                disabled={isLoading}
                required
              />
            </div>

            <div className="formGroup">
              <label htmlFor="country">Company Country</label>
              <select
                id="country"
                name="country"
                value={formData.country}
                onChange={handleChange}
                disabled={isLoading || countriesLoading}
                required
              >
                <option value="">
                  {countriesLoading ? 'Loading countries...' : 'Select country'}
                </option>
                {countries.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
            </div>

            <div className="formGroup">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="At least 8 characters"
                disabled={isLoading}
                required
                minLength={8}
              />
            </div>

            <div className="formGroup">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <input
                id="confirmPassword"
                type="password"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="Confirm your password"
                disabled={isLoading}
                required
                minLength={8}
              />
            </div>

            {error && <div className="errorAlert">{error}</div>}

            <button
              type="submit"
              className="button primary full"
              disabled={isLoading}
            >
              {isLoading ? 'Creating Account...' : 'Create Account'}
            </button>

            <div className="formFooter">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="link"
              >
                Back to Home
              </button>
            </div>
          </form>

          <div className="authDivider">
            Already have an account? <button
              type="button"
              onClick={() => navigate('/login')}
              className="link bold"
            >
              Login here
            </button>
          </div>
        </div>

        <aside className="authSideBar">
          <h2>Get Started</h2>
          <p>
            Create your account and start submitting reimbursement requests. It takes just a few minutes to get up and running.
          </p>
          <ul>
            <li>Quick registration process</li>
            <li>Immediate access to dashboard</li>
            <li>Real-time submission tracking</li>
            <li>Support at every step</li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
