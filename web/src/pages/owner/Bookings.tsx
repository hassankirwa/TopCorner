import { useEffect, useState } from 'react';

import { useMyVenues, useVenueBookings, useVenueSummary } from '../../api/owner';

function fmtKES(v: number | string | null | undefined) {
  if (v == null) return '—';
  return `KES ${Number(v).toLocaleString()}`;
}
function fmtWhen(iso: string) {
  return new Date(iso).toLocaleString('en-KE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_PILL: Record<string, string> = {
  CONFIRMED: 'active',
  COMPLETED: 'active',
  PAYMENT_PENDING: 'draft',
  HELD: 'draft',
  CANCELLED: 'suspended',
  EXPIRED: 'closed',
};

export default function Bookings() {
  const { data: venues } = useMyVenues();
  const [venueId, setVenueId] = useState<string>();

  useEffect(() => {
    if (!venueId && venues && venues.length > 0) setVenueId(venues[0].id);
  }, [venues, venueId]);

  const summary = useVenueSummary(venueId);
  const bookings = useVenueBookings(venueId);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 30 }}>Bookings &amp; Revenue</h1>
          <p className="muted">This month’s takings and upcoming reservations.</p>
        </div>
        {venues && venues.length > 0 && (
          <select value={venueId ?? ''} onChange={(e) => setVenueId(e.target.value)} style={{ width: 'auto', minWidth: 200 }}>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {venues && venues.length === 0 && <p className="muted">Add a turf first to see bookings.</p>}

      {summary.data && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 22 }}>
          <Stat label="Bookings (MTD)" value={String(summary.data.monthToDate.bookings)} />
          <Stat label="Gross revenue (MTD)" value={fmtKES(summary.data.monthToDate.grossRevenue)} />
          <Stat
            label="Your share (est.)"
            value={summary.data.monthToDate.estimatedOwnerShare == null ? 'Set up payouts' : fmtKES(summary.data.monthToDate.estimatedOwnerShare)}
            muted={summary.data.monthToDate.estimatedOwnerShare == null}
          />
          <Stat label="Upcoming matches (7d)" value={String(summary.data.upcomingMatches)} />
        </div>
      )}

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <h3>Reservations</h3>
        </div>
        {bookings.isLoading && <p className="muted" style={{ padding: 16 }}>Loading…</p>}
        {bookings.data && bookings.data.items.length === 0 && (
          <p className="muted" style={{ padding: 16 }}>No bookings yet for this turf.</p>
        )}
        {bookings.data && bookings.data.items.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Ref</th>
                <th>Pitch</th>
                <th>Player</th>
                <th>When</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {bookings.data.items.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{b.bookingReference}</td>
                  <td>{b.pitch}</td>
                  <td>
                    {b.player}
                    {b.playerPhone ? <div className="muted" style={{ fontSize: 11 }}>{b.playerPhone}</div> : null}
                  </td>
                  <td>{fmtWhen(b.startAt)}</td>
                  <td>
                    <span className={`pill ${STATUS_PILL[b.status] ?? 'closed'}`}>{b.status.replace(/_/g, ' ')}</span>
                  </td>
                  <td style={{ textAlign: 'right' }}>{fmtKES(b.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div style={{ fontFamily: 'var(--display)', fontSize: 26, marginTop: 6, color: muted ? 'var(--muted)' : 'var(--text)' }}>{value}</div>
    </div>
  );
}
