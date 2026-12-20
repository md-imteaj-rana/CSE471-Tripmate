import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/authHelpers';
import Loading from './Loading';
import NotificationBell from './NotificationBell';

export default function AppShell({
  children,
  sidebarContent = null,
  headerLeft = null,
  showCreatePlus = false,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const isHome = location.pathname === '/';

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logout();
      navigate('/login');
    } catch {
      setLogoutError('Could not log out. Please try again.');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="app-shell">
      {/* Left Grey Sidebar with Blue TN Logo (+ optional Homepage FILTER strip) */}
      <aside className="sidebar">
        <button
          type="button"
          className="tn-logo"
          aria-label="TripMate Home"
          onClick={() => navigate('/')}
        >
          <span>TN</span>
        </button>

        {sidebarContent && (
          <>
            <button
              type="button"
              className="nav-btn filter-toggle"
              aria-controls="trip-filters"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              {filtersOpen ? 'Hide filters' : 'Trip filters'}
            </button>
            <div id="trip-filters" className={filtersOpen ? 'filters-open' : ''}>
              {sidebarContent}
            </div>
          </>
        )}
      </aside>

      {/* White Rounded Main Panel */}
      <main className="main-panel">
        <header className={`top-nav ${headerLeft ? 'top-nav--with-search' : ''}`}>
          {headerLeft && <div className="top-nav__left">{headerLeft}</div>}

          <nav className="top-nav__actions" aria-label="Main navigation">
            {!isHome && (
              <button
                type="button"
                className="nav-btn"
                onClick={() => navigate('/')}
              >
                Home
              </button>
            )}

            {showCreatePlus && (
              <button
                type="button"
                className="nav-btn nav-btn--icon"
                title="Host a Trip"
                aria-label="Host a Trip"
                onClick={() => navigate('/host-trip')}
              >
                <span aria-hidden="true">+</span><span className="create-label"> Host a Trip</span>
              </button>
            )}

            <NotificationBell />

            <button
              type="button"
              className={`nav-btn ${location.pathname.startsWith('/my-trips') ? 'nav-btn--active' : ''}`}
              onClick={() => navigate('/my-trips')}
            >
              My Trips
            </button>

            {user?.role === 'student' && (
              <button
                type="button"
                className={`nav-btn ${location.pathname === '/my-requests' ? 'nav-btn--active' : ''}`}
                onClick={() => navigate('/my-requests')}
              >
                My Requests
              </button>
            )}

            <button
              type="button"
              className={`nav-btn ${location.pathname.startsWith('/host-requests') ? 'nav-btn--active' : ''}`}
              onClick={() => navigate('/host-requests')}
            >
              Join Requests
            </button>

            <button
              type="button"
              className={`nav-btn ${location.pathname.startsWith('/chats') ? 'nav-btn--active' : ''}`}
              onClick={() => navigate('/chats')}
            >
              Chats
            </button>

            <button
              type="button"
              className={`nav-btn ${location.pathname === '/profile' ? 'nav-btn--active' : ''}`}
              onClick={() => navigate('/profile')}
            >
              Profile
            </button>

            {user?.role && (
              <span
                className={`role-pill ${user.role === 'admin' ? 'role-pill--admin' : ''}`}
                title={`Signed in as ${user.role}`}
              >
                {user.role}
              </span>
            )}

            <button type="button" className="nav-btn" onClick={handleLogout} disabled={loggingOut}>
              {loggingOut ? <Loading>Logging out…</Loading> : 'Logout'}
            </button>
          </nav>
        </header>

        {logoutError && <div className="alert alert--error" role="alert">{logoutError}</div>}
        {children}
      </main>
    </div>
  );
}
