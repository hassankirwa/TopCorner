import { useState } from 'react';

import { useAdminUsers, useSetRoles, useUserStatusAction, type AdminUser, type UserStatus } from '../../api/admin';

const STATUS_PILL: Record<UserStatus, string> = {
  ACTIVE: 'active',
  PENDING_VERIFICATION: 'draft',
  SUSPENDED: 'suspended',
  DELETED: 'closed',
};

export default function Users() {
  const { data, isLoading } = useAdminUsers();
  const [q, setQ] = useState('');

  const rows =
    data?.filter((u) => {
      const hay = `${u.profile?.displayName ?? ''} ${u.email ?? ''} ${u.phone ?? ''}`.toLowerCase();
      return hay.includes(q.toLowerCase());
    }) ?? [];

  return (
    <div>
      <h1 style={{ fontSize: 30 }}>Users</h1>
      <p className="muted" style={{ marginBottom: 18 }}>Manage accounts and grant venue-owner access.</p>

      <input
        placeholder="Search name, email or phone…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ maxWidth: 320, marginBottom: 16 }}
      />

      {isLoading && <p className="muted">Loading…</p>}

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Roles</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <UserRow key={u.id} user={u} />
            ))}
            {rows.length === 0 && !isLoading && (
              <tr>
                <td colSpan={4} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                  No users match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UserRow({ user }: { user: AdminUser }) {
  const statusAction = useUserStatusAction();
  const setRoles = useSetRoles();
  const isOwner = user.roles.includes('VENUE_OWNER');
  const isSuspended = user.status === 'SUSPENDED';

  function toggleOwner() {
    const roles = isOwner ? user.roles.filter((r) => r !== 'VENUE_OWNER') : [...user.roles, 'VENUE_OWNER'];
    setRoles.mutate({ id: user.id, roles: roles.length ? roles : ['PLAYER'] });
  }

  return (
    <tr>
      <td>
        <div style={{ fontWeight: 700 }}>{user.profile?.displayName ?? 'Player'}</div>
        <div className="muted" style={{ fontSize: 11 }}>
          {user.email ?? user.phone ?? '—'}
        </div>
      </td>
      <td>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {user.roles.map((r) => (
            <span key={r} className="pill closed" style={{ fontSize: 10 }}>
              {r.replace(/_/g, ' ')}
            </span>
          ))}
        </div>
      </td>
      <td>
        <span className={`pill ${STATUS_PILL[user.status]}`}>{user.status.replace(/_/g, ' ')}</span>
      </td>
      <td style={{ textAlign: 'right' }}>
        <div style={{ display: 'inline-flex', gap: 8 }}>
          <button className="btn secondary sm" disabled={setRoles.isPending} onClick={toggleOwner}>
            {isOwner ? 'Revoke owner' : 'Make owner'}
          </button>
          {isSuspended ? (
            <button
              className="btn sm"
              disabled={statusAction.isPending}
              onClick={() => statusAction.mutate({ id: user.id, action: 'activate' })}
            >
              Activate
            </button>
          ) : (
            <button
              className="btn danger sm"
              disabled={statusAction.isPending}
              onClick={() => statusAction.mutate({ id: user.id, action: 'suspend' })}
            >
              Suspend
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
