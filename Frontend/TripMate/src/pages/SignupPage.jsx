import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getUniversities } from '../api/tripApi';
import Loading from '../components/Loading';
import { useRemoteData } from '../hooks/useRemoteData';
import { formatAuthError, useAuth } from '../context/authHelpers';

export default function SignupPage() {
  const { isAuthenticated, authLoading, signup } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [password, setPassword] = useState('');
  const { data: universities = [], loading, error: listError, refresh } = useRemoteData(getUniversities);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const matchedUniversity = useMemo(() => {
    const domain = email.split('@')[1]?.trim().toLowerCase();
    if (!domain) return null;
    return universities.find((u) => u.emailDomains?.includes(domain)) || null;
  }, [email, universities]);

  if (!authLoading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!displayName.trim() || !email.trim() || !password) {
      setError('Please fill in your name, email, and password.');
      return;
    }

    const emailInput = event.currentTarget.elements.namedItem('email');
    if (!emailInput?.checkValidity()) {
      setError('Please enter a valid email address.');
      emailInput?.focus();
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        displayName,
        username,
        email,
        password,
        department,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app-shell">
      <title>Sign Up | TripMate</title>
      <aside className="sidebar">
        <div className="tn-logo" aria-label="TripMate">
          <span>TN</span>
        </div>
      </aside>

      <main className="main-panel">
        <header className="top-nav">
          <Link to="/login" className="nav-btn auth-link-btn">
            Log In
          </Link>
        </header>

        <section className="auth-card">
          <h1 className="page-title">Join TripMate</h1>
          <p className="auth-subtitle">
            Anyone with a valid email address can create an account. University affiliation is matched automatically when available.
          </p>

          {authLoading && <Loading>Checking session…</Loading>}
          {error && (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          )}

          <form className="trip-form" onSubmit={handleSubmit} noValidate>
            <div className="pill-row">
              <label htmlFor="signup-name">Full Name : *</label>
              <div className="pill-input-wrap">
                <input
                  id="signup-name"
                  type="text"
                  className="pill-input"
                  placeholder="e.g. Ary Rahman"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            </div>

            <div className="pill-row">
              <label htmlFor="signup-username">Username (optional)</label>
              <div className="pill-input-wrap">
                <input
                  id="signup-username"
                  type="text"
                  className="pill-input"
                  placeholder="e.g. ary_rahman"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            </div>

            <div className="pill-row">
              <label htmlFor="signup-email">Email : *</label>
              <div className="pill-input-wrap">
                <input
                  id="signup-email"
                  type="email"
                  name="email"
                  className="pill-input"
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            {loading && <Loading>Loading universities…</Loading>}
            {listError && (
              <div className="alert alert--error home-alert" role="alert">
                {listError}
                <button className="nav-btn" type="button" onClick={refresh}>Retry</button>
              </div>
            )}
            {!loading && !listError && email.includes('@') && (
              <p className="auth-helper">
                {matchedUniversity
                  ? `Matched university: ${matchedUniversity.name} (${matchedUniversity.shortName})`
                  : 'Domain not in approved university list yet (account will be saved without university badge).'}
              </p>
            )}

            <div className="pill-row">
              <label htmlFor="signup-dept">Department :</label>
              <div className="pill-input-wrap">
                <input
                  id="signup-dept"
                  type="text"
                  className="pill-input"
                  placeholder="e.g. CSE"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
              </div>
            </div>

            <div className="pill-row">
              <label htmlFor="signup-password">Password : *</label>
              <div className="pill-input-wrap">
                <input
                  id="signup-password"
                  type="password"
                  className="pill-input"
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {universities.length > 0 && (
              <div className="auth-domains-box">
                <strong>Optional university email matching:</strong>
                <ul>
                  {universities.map((uni) => (
                    <li key={uni._id}>
                      {uni.shortName}: {uni.emailDomains.map((d) => `@${d}`).join(', ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="form-actions">
              <Link to="/login" className="nav-btn auth-link-btn">
                Already have an account?
              </Link>
              <button type="submit" className="btn-primary" disabled={submitting || authLoading}>
                {submitting ? <Loading>Creating account…</Loading> : 'Sign Up'}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
