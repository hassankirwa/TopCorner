import { Link } from 'react-router-dom';

import { useStats } from '../../api/admin';

export default function Overview() {
  const { data, isLoading, error } = useStats();

  return (
    <div>
      <h1 style={{ fontSize: 30 }}>Overview</h1>
      <p className="muted" style={{ marginBottom: 22 }}>Platform health at a glance.</p>

      {isLoading && <p className="muted">Loading…</p>}
      {error && <p style={{ color: 'var(--danger)' }}>Couldn’t load stats.</p>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14, marginBottom: 22 }}>
            <Stat label="Users" value={data.users.toLocaleString()} />
            <Stat label="Matches" value={data.matches.toLocaleString()} />
            <Stat label="Bookings" value={data.bookings.toLocaleString()} />
            <Stat label="Confirmed revenue" value={`KES ${data.revenue.toLocaleString()}`} />
          </div>

          <h3 style={{ marginBottom: 12 }}>Venues</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14 }}>
            <Stat label="Active" value={String(data.venues.active)} tone="active" />
            <Stat
              label="Pending approval"
              value={String(data.venues.draft)}
              tone="draft"
              action={data.venues.draft > 0 ? { to: '/admin/venues', label: 'Review →' } : undefined}
            />
            <Stat label="Suspended" value={String(data.venues.suspended)} tone="suspended" />
          </div>
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
  action,
}: {
  label: string;
  value: string;
  tone?: 'active' | 'draft' | 'suspended';
  action?: { to: string; label: string };
}) {
  const color = tone === 'active' ? 'var(--success)' : tone === 'draft' ? 'var(--warning)' : tone === 'suspended' ? 'var(--danger)' : 'var(--text)';
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div style={{ fontFamily: 'var(--display)', fontSize: 30, marginTop: 6, color }}>{value}</div>
      {action && (
        <Link to={action.to} style={{ fontSize: 13, fontWeight: 700 }}>
          {action.label}
        </Link>
      )}
    </div>
  );
}
