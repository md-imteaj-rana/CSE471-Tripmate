import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/authHelpers';
import AppShell from './AppShell';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { authLoading, authError, isAuthenticated, user, logout } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="app-shell">
        <aside>
          <div className="tn-logo" aria-label="TripMate">
            <span>TN</span>
          </div>
        </aside>
        <main className="main-panel">
          <p>Checking session...</p>
        </main>
      </div>
    );
  }

  if (authError && !isAuthenticated) {
    return (
      <div className="app-shell">
        <aside>
          <div className="tn-logo" aria-label="TripMate">
            <span>TN</span>
          </div>
        </aside>
        <main className="main-panel">
          <div className="alert alert--error" role="alert">
            {authError}
          </div>
          <button type="button" className="nav-btn" onClick={logout}>
            Back to Login
          </button>
        </main>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <AppShell>
        <h1 className="page-title">Access Denied</h1>
        <div className="alert alert--error" role="alert">
          Your role ({user.role}) does not have permission to view this page.
        </div>
      </AppShell>
    );
  }

  return children;
}
