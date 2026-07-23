import { NavLink, Outlet } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: string;
}

const OWNER_NAV: NavItem[] = [
  { to: '/owner', label: 'My Turfs', icon: '🏟️' },
  { to: '/owner/new', label: 'Add Turf', icon: '➕' },
  { to: '/owner/bookings', label: 'Bookings', icon: '📅' },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: '📊' },
  { to: '/admin/venues', label: 'Venues', icon: '🏟️' },
  { to: '/admin/users', label: 'Users', icon: '👥' },
];

export default function Shell({ section }: { section: 'owner' | 'admin' }) {
  const { me, signOut, isAdmin, isOwner } = useAuth();
  const nav = section === 'admin' ? ADMIN_NAV : OWNER_NAV;

  return (
    <div style={styles.layout}>
      <aside style={styles.sidebar}>
        <div style={styles.brand}>
          <span style={styles.logo}>⚽</span>
          <span style={styles.brandText}>
            TOP<span style={{ color: 'var(--accent)' }}>CORNER</span>
          </span>
        </div>
        <div className="label" style={{ padding: '0 8px', marginBottom: 8 }}>
          {section === 'admin' ? 'Admin console' : 'Owner console'}
        </div>
        <nav style={styles.nav}>
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === `/${section}`}
              style={({ isActive }) => ({ ...styles.navLink, ...(isActive ? styles.navLinkActive : {}) })}
            >
              <span>{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {isAdmin && isOwner && (
          <div style={{ marginTop: 'auto', paddingTop: 12 }}>
            <NavLink
              to={section === 'admin' ? '/owner' : '/admin'}
              style={{ ...styles.navLink, fontSize: 12 }}
            >
              <span>↔</span> {section === 'admin' ? 'Owner console' : 'Admin console'}
            </NavLink>
          </div>
        )}
      </aside>

      <div style={styles.main}>
        <header style={styles.topbar}>
          <div />
          <div style={styles.user}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 700 }}>{me?.displayName}</div>
              <div className="muted" style={{ fontSize: 12 }}>
                {me?.email}
              </div>
            </div>
            <div style={styles.avatar}>{me?.displayName?.[0]?.toUpperCase() ?? '?'}</div>
            <button className="btn secondary sm" onClick={signOut}>
              Sign out
            </button>
          </div>
        </header>
        <main style={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  layout: { display: 'flex', minHeight: '100vh' },
  sidebar: {
    width: 232,
    flexShrink: 0,
    borderRight: '1px solid var(--border)',
    padding: 18,
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    background: 'var(--bg-elev)',
  },
  brand: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22, padding: '0 8px' },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 10,
    background: 'var(--accent)',
    display: 'grid',
    placeItems: 'center',
    fontSize: 18,
  },
  brandText: { fontFamily: 'var(--display)', fontSize: 20, letterSpacing: 0.5 },
  nav: { display: 'flex', flexDirection: 'column', gap: 4 },
  navLink: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 12px',
    borderRadius: 10,
    color: 'var(--text-2)',
    fontWeight: 600,
    fontSize: 14,
  },
  navLinkActive: { background: 'var(--surface)', color: 'var(--text)' },
  main: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 },
  topbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 28px',
    borderBottom: '1px solid var(--border)',
  },
  user: { display: 'flex', alignItems: 'center', gap: 14 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: '50%',
    background: 'var(--surface-alt)',
    display: 'grid',
    placeItems: 'center',
    fontWeight: 800,
  },
  content: { padding: 28, maxWidth: 1100, width: '100%' },
};
