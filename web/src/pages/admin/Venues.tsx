import { useState } from 'react';

import { useAdminVenues, useVenueAction } from '../../api/admin';
import type { VenueStatus } from '../../api/types';

const PILL: Record<VenueStatus, string> = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CLOSED: 'closed',
};

export default function Venues() {
  const { data, isLoading } = useAdminVenues();
  const action = useVenueAction();
  const [filter, setFilter] = useState<'all' | VenueStatus>('all');

  const rows = data?.filter((v) => filter === 'all' || v.status === filter) ?? [];

  return (
    <div>
      <h1 style={{ fontSize: 30 }}>Venues</h1>
      <p className="muted" style={{ marginBottom: 18 }}>Approve new turfs and manage listings.</p>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {(['all', 'DRAFT', 'ACTIVE', 'SUSPENDED'] as const).map((f) => (
          <button key={f} className={filter === f ? 'btn sm' : 'btn secondary sm'} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {isLoading && <p className="muted">Loading…</p>}

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Turf</th>
              <th>Owner</th>
              <th>City</th>
              <th>Pitches</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id}>
                <td style={{ fontWeight: 700 }}>{v.name}</td>
                <td>
                  {v.owner?.profile?.displayName ?? '—'}
                  {v.owner?.email ? <div className="muted" style={{ fontSize: 11 }}>{v.owner.email}</div> : null}
                </td>
                <td>{v.city}</td>
                <td>{v._count?.pitches ?? 0}</td>
                <td>
                  <span className={`pill ${PILL[v.status]}`}>{v.status}</span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  {v.status !== 'ACTIVE' ? (
                    <button
                      className="btn sm"
                      disabled={action.isPending}
                      onClick={() => action.mutate({ id: v.id, action: 'approve' })}
                    >
                      Approve
                    </button>
                  ) : (
                    <button
                      className="btn secondary sm"
                      disabled={action.isPending}
                      onClick={() => action.mutate({ id: v.id, action: 'suspend' })}
                    >
                      Suspend
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && !isLoading && (
              <tr>
                <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                  No venues in this view.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
