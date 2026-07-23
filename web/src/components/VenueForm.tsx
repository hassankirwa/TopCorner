import { useState } from 'react';

import { AMENITIES, type VenuePayload } from '../api/types';
import MapPicker from './MapPicker';

// Accept API records whose optional strings are `null` rather than `undefined`.
type VenueInit = { [K in keyof VenuePayload]?: VenuePayload[K] | null };

// Nairobi CBD — a sensible default center for a new turf.
const DEFAULT: VenuePayload = {
  name: '',
  description: '',
  phone: '',
  email: '',
  website: '',
  instagram: '',
  address: '',
  city: 'Nairobi',
  latitude: -1.2921,
  longitude: 36.8219,
};

export default function VenueForm({
  initial,
  submitLabel,
  busy,
  error,
  onSubmit,
}: {
  initial?: VenueInit;
  submitLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (payload: VenuePayload) => void;
}) {
  const [form, setForm] = useState<VenuePayload>(() => {
    const merged: VenuePayload = { ...DEFAULT };
    if (initial) {
      for (const key of Object.keys(DEFAULT) as (keyof VenuePayload)[]) {
        const v = initial[key];
        if (v !== null && v !== undefined) (merged[key] as VenuePayload[typeof key]) = v as never;
      }
    }
    return merged;
  });
  const set = <K extends keyof VenuePayload>(k: K, v: VenuePayload[K]) => setForm((f) => ({ ...f, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit({
      ...form,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
    });
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <h3 style={{ marginBottom: 14 }}>Basics</h3>
        <div className="field">
          <span className="label">Turf name</span>
          <input value={form.name} onChange={(e) => set('name', e.target.value)} required placeholder="Goal Arena Westlands" />
        </div>
        <div className="field">
          <span className="label">Description</span>
          <textarea
            value={form.description ?? ''}
            onChange={(e) => set('description', e.target.value)}
            rows={3}
            placeholder="Two floodlit 5-a-side pitches, secure parking…"
          />
        </div>
        <div className="grid2">
          <div className="field">
            <span className="label">City</span>
            <input value={form.city} onChange={(e) => set('city', e.target.value)} required />
          </div>
          <div className="field">
            <span className="label">Address</span>
            <input value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} placeholder="Waiyaki Way" />
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 14 }}>Location</h3>
        <p className="muted" style={{ marginTop: -6, marginBottom: 12, fontSize: 13 }}>
          Click the map or drag the pin. You can fine-tune the coordinates below.
        </p>
        <MapPicker
          lat={Number(form.latitude)}
          lng={Number(form.longitude)}
          onChange={(lat, lng) => setForm((f) => ({ ...f, latitude: lat, longitude: lng }))}
        />
        <div className="grid2" style={{ marginTop: 14 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <span className="label">Latitude</span>
            <input
              type="number"
              step="any"
              value={form.latitude}
              onChange={(e) => set('latitude', Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <span className="label">Longitude</span>
            <input
              type="number"
              step="any"
              value={form.longitude}
              onChange={(e) => set('longitude', Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 14 }}>Contact</h3>
        <div className="grid2">
          <div className="field">
            <span className="label">Phone</span>
            <input value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} placeholder="+254 7…" />
          </div>
          <div className="field">
            <span className="label">Email</span>
            <input value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} placeholder="book@myturf.co.ke" />
          </div>
          <div className="field">
            <span className="label">Website</span>
            <input value={form.website ?? ''} onChange={(e) => set('website', e.target.value)} placeholder="https://myturf.co.ke" />
          </div>
          <div className="field">
            <span className="label">Instagram</span>
            <input value={form.instagram ?? ''} onChange={(e) => set('instagram', e.target.value)} placeholder="https://instagram.com/myturf" />
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 14 }}>Amenities</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {AMENITIES.map(({ key, label }) => {
            const on = !!form[key];
            return (
              <button
                type="button"
                key={key}
                onClick={() => set(key, !on as never)}
                className={on ? 'pill active' : 'pill closed'}
                style={{ cursor: 'pointer', border: 'none', padding: '8px 12px', fontSize: 12 }}
              >
                {on ? '✓ ' : ''}
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</p>}

      <div>
        <button className="btn" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
