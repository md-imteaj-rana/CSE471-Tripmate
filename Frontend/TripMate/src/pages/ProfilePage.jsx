import { useState } from 'react';
import { createUniversity, getUniversities, updateMyProfile } from '../api/tripApi';
import AppShell from '../components/AppShell';
import Loading from '../components/Loading';
import { useRemoteData } from '../hooks/useRemoteData';
import { useAuth } from '../context/authHelpers';

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(user?.profile?.displayName || '');
  const [department, setDepartment] = useState(user?.profile?.department || '');
  const [bio, setBio] = useState(user?.profile?.bio || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Admin-only RBAC state: view & add approved universities
  const isAdmin = user?.role === 'admin';
  const [adding, setAdding] = useState(false);
  const { data: universities = [], loading, error: listError, refresh } = useRemoteData(
    isAdmin ? getUniversities : null
  );
  const [uniName, setUniName] = useState('');
  const [uniShort, setUniShort] = useState('');
  const [uniDomains, setUniDomains] = useState('');
  const [uniStatus, setUniStatus] = useState('');

  async function handleProfileSave(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);
    try {
      await updateMyProfile({ displayName, department, bio });
      await refreshProfile();
      setMessage('Profile updated in MongoDB.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddUniversity(e) {
    e.preventDefault();
    setUniStatus('');
    setAdding(true);
    try {
      const domains = uniDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);
      const created = await createUniversity({
        name: uniName,
        shortName: uniShort,
        emailDomains: domains,
      });
      refresh();
      setUniName('');
      setUniShort('');
      setUniDomains('');
      setUniStatus(`Added ${created.name}.`);
    } catch (err) {
      setUniStatus(err.message);
    } finally {
      setAdding(false);
    }
  }

  return (
    <AppShell>
      <title>{`${user.profile.displayName} · My Profile | TripMate`}</title>
      <h1 className="page-title">My Profile &amp; Account Role</h1>

      <section className="profile-card">
        <div className="profile-meta">
          <span>
            <strong>Public ID:</strong> {user?.publicUserId}
          </span>
          <span>
            <strong>Username:</strong> @{user?.username}
          </span>
          <span>
            <strong>Email:</strong> {user?.email}
          </span>
          <span>
            <strong>Role:</strong> {user?.role}
          </span>
          <span>
            <strong>University:</strong>{' '}
            {user?.university ? `${user.university.name} (${user.university.shortName})` : 'Not linked'}
          </span>
          <span>
            <strong>Host Rating:</strong>{' '}
            {user?.ratingSummary?.reviewCount > 0
              ? `${Number(user.ratingSummary.average).toFixed(1)} / 5 (${user.ratingSummary.reviewCount} ${
                  user.ratingSummary.reviewCount === 1 ? 'review' : 'reviews'
                })`
              : 'No reviews yet'}
          </span>
          <span>
            <strong>Travel Guide Badge:</strong>{' '}
            {user?.travelGuideBadge?.earned ? (
              <span className="status-badge">Travel Guide</span>
            ) : (
              'Not earned yet (requires 10 completed hosted trips & 3.5+ rating)'
            )}
          </span>
        </div>

        {error && (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        )}
        {message && (
          <div className="alert alert--success" role="status">
            {message}
          </div>
        )}

        <form className="trip-form" onSubmit={handleProfileSave}>
          <div className="pill-row">
            <label htmlFor="profile-display-name">Display Name :</label>
            <div className="pill-input-wrap">
              <input
                id="profile-display-name"
                type="text"
                className="pill-input"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
          </div>

          <div className="pill-row">
            <label htmlFor="profile-dept">Department :</label>
            <div className="pill-input-wrap">
              <input
                id="profile-dept"
                type="text"
                className="pill-input"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>
          </div>

          <div className="pill-row">
            <label htmlFor="profile-bio">Bio :</label>
            <div className="pill-input-wrap">
              <textarea
                id="profile-bio"
                className="description-textarea"
                style={{ minHeight: '80px' }}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? <Loading>Saving…</Loading> : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>

      {isAdmin && (
        <section className="profile-card" style={{ marginTop: '24px' }}>
          <h2 className="section-title" style={{ marginTop: 0 }}>
            Admin RBAC: Approved Universities
          </h2>
          {uniStatus && <div className="alert">{uniStatus}</div>}

          <form className="trip-form" onSubmit={handleAddUniversity}>
            <div className="two-col-grid">
              <div className="pill-row">
                <label htmlFor="uni-name">Name :</label>
                <input
                  id="uni-name"
                  type="text"
                  className="pill-input"
                  placeholder="e.g. Jahangirnagar University"
                  required
                  value={uniName}
                  onChange={(e) => setUniName(e.target.value)}
                />
              </div>
              <div className="pill-row">
                <label htmlFor="uni-short">Short Name :</label>
                <input
                  id="uni-short"
                  type="text"
                  className="pill-input"
                  placeholder="e.g. JU"
                  required
                  value={uniShort}
                  onChange={(e) => setUniShort(e.target.value)}
                />
              </div>
            </div>
            <div className="pill-row">
              <label htmlFor="uni-domains">Domains :</label>
              <input
                id="uni-domains"
                type="text"
                className="pill-input"
                placeholder="Comma-separated, e.g. juniv.edu"
                required
                value={uniDomains}
                onChange={(e) => setUniDomains(e.target.value)}
              />
            </div>
            <div className="form-actions">
              <button type="submit" className="nav-btn" disabled={adding}>
                {adding ? <Loading>Adding university…</Loading> : '+ Add Approved University'}
              </button>
            </div>
          </form>

          {loading && <Loading>Loading universities…</Loading>}
          {listError && (
            <div className="alert alert--error home-alert" role="alert">
              {listError}
              <button className="nav-btn" type="button" onClick={refresh}>Retry</button>
            </div>
          )}
          {universities.length > 0 && (
            <ul className="uni-list">
              {universities.map((u) => (
                <li key={u._id}>
                  <strong>{u.shortName}</strong> — {u.name} ({u.emailDomains.join(', ')})
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </AppShell>
  );
}
