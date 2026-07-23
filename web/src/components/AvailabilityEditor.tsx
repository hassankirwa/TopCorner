import { useState } from 'react';

import { ApiError } from '../api/client';
import { useAddBlackout, useAddRule, useRemoveBlackout, useRemoveRule } from '../api/owner';
import { DAY_NAMES, type Pitch } from '../api/types';

function errMsg(e: unknown) {
  return e instanceof ApiError ? e.message : e ? 'Something went wrong.' : null;
}

export default function AvailabilityEditor({ venueId, pitch }: { venueId: string; pitch: Pitch }) {
  return (
    <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 14, display: 'grid', gap: 20 }}>
      <WeeklyRules venueId={venueId} pitch={pitch} />
      <Blackouts venueId={venueId} pitch={pitch} />
    </div>
  );
}

function WeeklyRules({ venueId, pitch }: { venueId: string; pitch: Pitch }) {
  const add = useAddRule(venueId, pitch.id);
  const remove = useRemoveRule(venueId, pitch.id);
  const rules = pitch.availabilityRules ?? [];

  const [dayOfWeek, setDay] = useState(1);
  const [startTime, setStart] = useState('08:00');
  const [endTime, setEnd] = useState('22:00');
  const [slot, setSlot] = useState(60);
  const [price, setPrice] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    add.mutate(
      {
        dayOfWeek,
        startTime,
        endTime,
        slotDurationMinutes: slot,
        ...(price ? { priceOverride: Number(price) } : {}),
      },
      { onSuccess: () => setPrice('') },
    );
  }

  return (
    <div>
      <div className="label" style={{ marginBottom: 10, color: 'var(--text-2)' }}>
        Weekly opening hours
      </div>

      {rules.length === 0 ? (
        <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
          No hours set — this pitch won’t generate bookable slots until you add at least one rule.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {rules.map((r) => (
            <div
              key={r.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                background: 'var(--surface-alt)',
                borderRadius: 10,
                padding: '8px 12px',
              }}
            >
              <div style={{ fontSize: 13 }}>
                <strong>{DAY_NAMES[r.dayOfWeek]}</strong> · {r.startTime}–{r.endTime} · {r.slotDurationMinutes} min slots
                {r.priceOverride != null ? ` · KES ${Number(r.priceOverride).toLocaleString()}` : ''}
              </div>
              <button
                className="btn secondary sm"
                disabled={remove.isPending}
                onClick={() => remove.mutate(r.id)}
                title="Remove"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={submit} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end' }}>
        <label style={{ display: 'grid', gap: 4 }}>
          <span className="label">Day</span>
          <select value={dayOfWeek} onChange={(e) => setDay(Number(e.target.value))} style={{ width: 130 }}>
            {DAY_NAMES.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span className="label">Open</span>
          <input type="time" value={startTime} onChange={(e) => setStart(e.target.value)} style={{ width: 120 }} />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span className="label">Close</span>
          <input type="time" value={endTime} onChange={(e) => setEnd(e.target.value)} style={{ width: 120 }} />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span className="label">Slot (min)</span>
          <input
            type="number"
            min={30}
            max={240}
            step={30}
            value={slot}
            onChange={(e) => setSlot(Number(e.target.value))}
            style={{ width: 90 }}
          />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span className="label">Price override</span>
          <input
            type="number"
            min={0}
            placeholder="optional"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            style={{ width: 120 }}
          />
        </label>
        <button className="btn sm" disabled={add.isPending}>
          {add.isPending ? 'Adding…' : 'Add hours'}
        </button>
      </form>
      {errMsg(add.error) && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 8 }}>{errMsg(add.error)}</p>}
    </div>
  );
}

function Blackouts({ venueId, pitch }: { venueId: string; pitch: Pitch }) {
  const add = useAddBlackout(venueId, pitch.id);
  const remove = useRemoveBlackout(venueId, pitch.id);
  const blackouts = pitch.blackouts ?? [];

  const [startAt, setStart] = useState('');
  const [endAt, setEnd] = useState('');
  const [reason, setReason] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!startAt || !endAt) return;
    add.mutate(
      {
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        ...(reason ? { reason } : {}),
      },
      {
        onSuccess: () => {
          setStart('');
          setEnd('');
          setReason('');
        },
      },
    );
  }

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div>
      <div className="label" style={{ marginBottom: 10, color: 'var(--text-2)' }}>
        Closures &amp; blackouts
      </div>

      {blackouts.length === 0 ? (
        <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
          No upcoming closures. Add one to block bookings for maintenance, private events, etc.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {blackouts.map((b) => (
            <div
              key={b.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                background: 'var(--surface-alt)',
                borderRadius: 10,
                padding: '8px 12px',
              }}
            >
              <div style={{ fontSize: 13 }}>
                {fmt(b.startAt)} → {fmt(b.endAt)}
                {b.reason ? <span className="muted"> · {b.reason}</span> : null}
              </div>
              <button className="btn secondary sm" disabled={remove.isPending} onClick={() => remove.mutate(b.id)}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={submit} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end' }}>
        <label style={{ display: 'grid', gap: 4 }}>
          <span className="label">From</span>
          <input type="datetime-local" value={startAt} onChange={(e) => setStart(e.target.value)} style={{ width: 210 }} required />
        </label>
        <label style={{ display: 'grid', gap: 4 }}>
          <span className="label">To</span>
          <input type="datetime-local" value={endAt} onChange={(e) => setEnd(e.target.value)} style={{ width: 210 }} required />
        </label>
        <label style={{ display: 'grid', gap: 4, flex: 1, minWidth: 160 }}>
          <span className="label">Reason</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Maintenance" />
        </label>
        <button className="btn sm" disabled={add.isPending}>
          {add.isPending ? 'Adding…' : 'Add closure'}
        </button>
      </form>
      {errMsg(add.error) && <p style={{ color: 'var(--danger)', fontSize: 12, marginTop: 8 }}>{errMsg(add.error)}</p>}
    </div>
  );
}
