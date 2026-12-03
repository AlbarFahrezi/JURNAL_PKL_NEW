import { useEffect, useState } from 'react';
import Icon from './Icons';
import IsmLogo from './components/IsmLogo';

function getInitials(name) {
  if (typeof name !== 'string' || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function AppShell({
  user = null,
  nav = [],
  view = 'dashboard',
  currentLabel = 'Dashboard',
  onNavigate = () => {},
  onBack = () => {},
  canGoBack = false,
  onLogout = () => {},
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark') return saved;
      if (typeof window !== 'undefined' && window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
      }
    } catch {
      // abaikan jika storage dibatasi
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // abaikan jika storage dibatasi
    }
  }, [theme]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSelectNav = (id) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const navItems = Array.isArray(nav) ? nav : [];
  const totalNavBadges = navItems.reduce(
    (sum, item) => sum + Number(item.badge || 0),
    0
  );
  const initials = getInitials(user?.name);
  const roleLabel =
    user?.role === 'administrator' ? 'Administrator' : user?.role || 'Staff';

  return (
    <div className="app-shell">
      {mobileMenuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <IsmLogo className="brand-mark-svg" />
          </div>
          <div className="brand-text">
            <strong>Inventory</strong>
            <span>System Management</span>
          </div>
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <nav>
          {navItems.map((n, index) => (
            <div className="nav-entry" key={n.id}>
              {(index === 0 || navItems[index - 1].section !== n.section) && (
                <div className="nav-section-title">{n.section}</div>
              )}

              <button
                type="button"
                className={view === n.id ? 'nav-item active' : 'nav-item'}
                onClick={() => handleSelectNav(n.id)}
              >
                <span className="nav-icon">
                  <Icon name={n.icon} size={16} />
                </span>
                <span className="nav-label">{n.label}</span>
                {Number(n.badge) > 0 && (
                  <span className="nav-badge">
                    {Number(n.badge) > 99 ? '99+' : n.badge}
                  </span>
                )}
              </button>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`user-mini ${view === 'profile' ? 'active' : ''}`}
            onClick={() => handleSelectNav('profile')}
            title="Pengaturan & detail akun"
          >
            <div className="user-avatar">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user?.name || 'Avatar'}
                  className="user-avatar-img"
                />
              ) : (
                initials
              )}
              <i className="status-dot" title="Sesi Aktif" />
            </div>

            <div className="user-meta">
              <strong>{user?.name || 'User'}</strong>
              <small>{user?.email || '-'}</small>
              <span className="role-pill">{roleLabel}</span>
            </div>

            <span className="user-chevron">
              <Icon name="chevronRight" size={15} />
            </span>
          </button>

          <button type="button" className="logout-button" onClick={onLogout}>
            <Icon name="logout" size={15} />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              style={{ position: 'relative' }}
            >
              <Icon name="menu" size={18} />
              {totalNavBadges > 0 && (
                <span className="mobile-menu-dot" aria-hidden="true" />
              )}
            </button>

            {canGoBack && (
              <button
                type="button"
                className="topbar-back-btn"
                onClick={onBack}
                title="Kembali ke halaman sebelumnya"
              >
                <Icon name="arrowLeft" size={15} />
              </button>
            )}

            <div className="topbar-breadcrumb">
              <span className="topbar-root">Workspace</span>
              <span className="topbar-sep">/</span>
              <strong>{currentLabel || 'Dashboard'}</strong>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Ganti ke mode terang'
                  : 'Ganti ke mode gelap'
              }
              title={
                theme === 'dark'
                  ? 'Ganti ke mode terang'
                  : 'Ganti ke mode gelap'
              }
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
              <span className="theme-label">
                {theme === 'dark' ? 'Light' : 'Dark'}
              </span>
            </button>

            <button
              type="button"
              className={`mobile-avatar-btn ${view === 'profile' ? 'active' : ''}`}
              onClick={() => handleSelectNav('profile')}
              title={`Profil: ${user?.name || 'User'}`}
            >
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user?.name || 'Avatar'}
                  className="user-avatar-img"
                />
              ) : (
                initials
              )}
            </button>
          </div>
        </header>

        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}