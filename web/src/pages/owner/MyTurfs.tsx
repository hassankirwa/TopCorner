import { Link } from 'react-router-dom';

import { useMyVenues } from '../../api/owner';
import type { VenueStatus } from '../../api/types';

const PILL: Record<VenueStatus, string> = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CLOSED: 'closed',
};

const STATUS_NOTE: Record<VenueStatus, string> = {
  DRAFT: 'Awaiting admin approval',
  ACTIVE: 'Live and bookable',
  SUSPENDED: 'Suspended by admin',
  CLOSED: 'Closed',
};

export default function MyTurfs() {
  const { data, isLoading, error } = useMyVenues();

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 30 }}>My Turfs</h1>
          <p className="muted">Manage your venues, pitches and availability.</p>
        </div>
        <Link to="/owner/new" className="btn">
          + Add Turf
        </Link>
      </div>

      {isLoading && <p className="muted">Loading your turfs…</p>}
      {error && <p style={{ color: 'var(--danger)' }}>Couldn’t load your turfs.</p>}

      {data && data.length === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🏟️</div>
          <h3 style={{ marginBottom: 6 }}>No turfs yet</h3>
          <p className="muted" style={{ marginBottom: 18 }}>
            Post your first turf — add its location, pitches and contact details.
          </p>
          <Link to="/owner/new" className="btn">
            + Add your first turf
          </Link>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
        {data?.map((v) => (
          <Link key={v.id} to={`/owner/turf/${v.id}`} className="card" style={{ color: 'var(--text)', display: 'block' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 8 }}>
              <h3 style={{ fontSize: 20 }}>{v.name}</h3>
              <span className={`pill ${PILL[v.status]}`}>{v.status}</span>
            </div>
            <p className="muted" style={{ fontSize: 13, margin: '6px 0 14px' }}>
              {v.city}
              {v.address ? ` · ${v.address}` : ''}
            </p>
            <div style={{ display: 'flex', gap: 18 }}>
              <div>
                <div style={{ fontSize: 22, fontFamily: 'var(--display)' }}>{v.pitches?.length ?? 0}</div>
                <div className="label">Pitches</div>
              </div>
              <div>
                <div style={{ fontSize: 13, marginTop: 4 }} className="muted">
                  {STATUS_NOTE[v.status]}
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
