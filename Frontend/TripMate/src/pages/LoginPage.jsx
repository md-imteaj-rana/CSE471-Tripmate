import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Loading from '../components/Loading';
import { formatAuthError, useAuth } from '../context/authHelpers';

export default function LoginPage() {
  const { isAuthenticated, authLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!authLoading && isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app-shell">
      <title>Log In | TripMate</title>
      <aside className="sidebar">
        <div className="tn-logo" aria-label="TripMate">
          <span>TN</span>
        </div>
      </aside>

      <main className="main-panel">
        <header className="top-nav">
          <Link to="/signup" className="nav-btn auth-link-btn">
            Sign Up
          </Link>
        </header>

        <section className="auth-card">
          <h1 className="page-title">Welcome back to TripMate</h1>
          <p className="auth-subtitle">
            Sign in with your account to browse and filter inter-university student trips.
          </p>

          {authLoading && <Loading>Checking session…</Loading>}
          {error && (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          )}

          <form className="trip-form" onSubmit={handleSubmit} noValidate>
            <div className="pill-row">
              <label htmlFor="login-email">Email :</label>
              <div className="pill-input-wrap">
                <input
                  id="login-email"
                  type="email"
                  className="pill-input"
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="pill-row">
              <label htmlFor="login-password">Password :</label>
              <div className="pill-input-wrap">
                <input
                  id="login-password"
                  type="password"
                  className="pill-input"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="form-actions">
              <Link to="/signup" className="nav-btn auth-link-btn">
                Create Account
              </Link>
              <button type="submit" className="btn-primary" disabled={submitting || authLoading}>
                {submitting ? <Loading>Signing in…</Loading> : 'Log In'}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
