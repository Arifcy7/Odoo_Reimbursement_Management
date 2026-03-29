import { createContext, useContext, useState, useEffect } from 'react';
import { apiClient } from '../services/apiClient';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [company, setCompany] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Initialize auth state from localStorage on mount
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const token = localStorage.getItem('authToken');
        const userData = localStorage.getItem('user');
        const companyData = localStorage.getItem('company');

        if (token && userData) {
          const response = await apiClient.get('/auth/verify');
          if (response.data?.valid) {
            const storedUser = JSON.parse(userData);
            const storedCompany = companyData ? JSON.parse(companyData) : null;
            setUser(storedUser);
            setCompany(storedCompany);
            setIsAuthenticated(true);
          } else {
            localStorage.removeItem('authToken');
            localStorage.removeItem('user');
            localStorage.removeItem('company');
          }
        }
      } catch (err) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('user');
        localStorage.removeItem('company');
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (email, password) => {
    setError(null);
    try {
      const response = await apiClient.post('/auth/login', {
        email,
        password,
      });

      const { token, user: userPayload, company: companyPayload } = response.data;

      localStorage.setItem('authToken', token);
      localStorage.setItem('user', JSON.stringify(userPayload));
      localStorage.setItem('company', JSON.stringify(companyPayload || null));

      setUser(userPayload);
      setCompany(companyPayload || null);
      setIsAuthenticated(true);

      return userPayload;
    } catch (err) {
      const errorMessage = err.response?.data?.error || 'Login failed';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const register = async (formData) => {
    setError(null);
    try {
      const response = await apiClient.post('/auth/signup', {
        name: `${formData.firstName} ${formData.lastName}`.trim(),
        email: formData.email,
        password: formData.password,
        country: formData.country,
      });

      const { token, user: userPayload, company: companyPayload } = response.data;

      localStorage.setItem('authToken', token);
      localStorage.setItem('user', JSON.stringify(userPayload));
      localStorage.setItem('company', JSON.stringify(companyPayload || null));

      setUser(userPayload);
      setCompany(companyPayload || null);
      setIsAuthenticated(true);

      return userPayload;
    } catch (err) {
      const errorMessage = err.response?.data?.error || 'Registration failed';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const logout = () => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    localStorage.removeItem('company');
    setUser(null);
    setCompany(null);
    setIsAuthenticated(false);
    setError(null);
  };

  const value = {
    user,
    company,
    isAuthenticated,
    isLoading,
    error,
    login,
    register,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
