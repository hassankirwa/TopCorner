import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { ApiError } from '../../api/client';
import { useCreatePitch, useMyVenue, useUpdateVenue } from '../../api/owner';
import { FORMATS, SURFACES, type Pitch, type PitchPayload, type VenueStatus } from '../../api/types';
import AvailabilityEditor from '../../components/AvailabilityEditor';
import VenueForm from '../../components/VenueForm';

const PILL: Record<VenueStatus, string> = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CLOSED: 'closed',
};

export default function TurfDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: venue, isLoading } = useMyVenue(id);
  const update = useUpdateVenue(id!);
  const [tab, setTab] = useState<'details' | 'pitches'>('details');

  if (isLoading) return <p className="muted">Loading…</p>;
  if (!venue) return <p style={{ color: 'var(--danger)' }}>Turf not found.</p>;

  return (
    <div style={{ maxWidth: 760 }}>
      <Link to="/owner" className="muted" style={{ fontSize: 13 }}>
        ← Back to My Turfs
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '8px 0 4px' }}>
        <h1 style={{ fontSize: 30 }}>{venue.name}</h1>
        <span className={`pill ${PILL[venue.status]}`}>{venue.status}</span>
      </div>
      <p className="muted" style={{ marginBottom: 18 }}>
        {venue.city}
        {venue.address ? ` · ${venue.address}` : ''}
      </p>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {(['details', 'pitches'] as const).map((t) => (
          <button
            key={t}
            className={tab === t ? 'btn sm' : 'btn secondary sm'}
            onClick={() => setTab(t)}
            style={{ textTransform: 'capitalize' }}
          >
            {t === 'pitches' ? `Pitches (${venue.pitches?.length ?? 0})` : 'Details'}
          </button>
        ))}
      </div>

      {tab === 'details' && (
        <VenueForm
          initial={venue}
          submitLabel="Save changes"
          busy={update.isPending}
          error={update.error instanceof ApiError ? update.error.message : update.error ? 'Something went wrong.' : null}
          onSubmit={(p) => update.mutate(p)}
        />
      )}

      {tab === 'pitches' && <PitchesTab venueId={venue.id} pitches={venue.pitches ?? []} />}
    </div>
  );
}

function PitchesTab({ venueId, pitches }: { venueId: string; pitches: Pitch[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {pitches.length > 0 ? (
        pitches.map((p) => <PitchCard key={p.id} venueId={venueId} pitch={p} />)
      ) : (
        <p className="muted">No pitches yet — add one below.</p>
      )}

      <AddPitch venueId={venueId} />
    </div>
  );
}

function PitchCard({ venueId, pitch: p }: { venueId: string; pitch: Pitch }) {
  const [open, setOpen] = useState(false);
  const ruleCount = p.availabilityRules?.length ?? 0;
  const blackoutCount = p.blackouts?.length ?? 0;

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
        <div>
          <h3 style={{ fontSize: 18 }}>{p.name}</h3>
          <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            {p.formatSupported.join(' · ')} · {String(p.surfaceType).replace(/_/g, ' ').toLowerCase()} · up to {p.capacity} players
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: 'var(--display)', fontSize: 20 }}>KES {Number(p.basePrice).toLocaleString()}</div>
          <div className="label">per slot</div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
        <span className="muted" style={{ fontSize: 12 }}>
          {ruleCount} weekly rule{ruleCount === 1 ? '' : 's'}
          {blackoutCount > 0 ? ` · ${blackoutCount} upcoming closure${blackoutCount === 1 ? '' : 's'}` : ''}
        </span>
        <button className="btn secondary sm" onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide availability' : 'Manage availability'}
        </button>
      </div>

      {open && <AvailabilityEditor venueId={venueId} pitch={p} />}
    </div>
  );
}

function AddPitch({ venueId }: { venueId: string }) {
  const create = useCreatePitch(venueId);
  const [name, setName] = useState('');
  const [surfaceType, setSurface] = useState(SURFACES[0].value);
  const [formats, setFormats] = useState<string[]>(['5v5']);
  const [capacity, setCapacity] = useState(10);
  const [basePrice, setBasePrice] = useState(2000);
  const [floodlit, setFloodlit] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload: PitchPayload = { name, surfaceType, formatSupported: formats, capacity, basePrice, floodlit };
    create.mutate(payload, {
      onSuccess: () => {
        setName('');
        setFormats(['5v5']);
        setCapacity(10);
        setBasePrice(2000);
        setFloodlit(false);
      },
    });
  }

  const toggleFormat = (f: string) =>
    setFormats((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));

  return (
    <form onSubmit={submit} className="card" style={{ borderStyle: 'dashed' }}>
      <h3 style={{ marginBottom: 14 }}>Add a pitch</h3>
      <div className="grid2">
        <div className="field">
          <span className="label">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Pitch A" />
        </div>
        <div className="field">
          <span className="label">Surface</span>
          <select value={surfaceType} onChange={(e) => setSurface(e.target.value as typeof surfaceType)}>
            {SURFACES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="label">Capacity (max players)</span>
          <input type="number" min={2} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
        </div>
        <div className="field">
          <span className="label">Base price (KES / slot)</span>
          <input type="number" min={0} value={basePrice} onChange={(e) => setBasePrice(Number(e.target.value))} />
        </div>
      </div>
      <div className="field">
        <span className="label">Formats supported</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {FORMATS.map((f) => (
            <button
              type="button"
              key={f}
              onClick={() => toggleFormat(f)}
              className={formats.includes(f) ? 'pill active' : 'pill closed'}
              style={{ cursor: 'pointer', border: 'none', padding: '8px 12px', fontSize: 12 }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 14 }}>
        <input type="checkbox" checked={floodlit} onChange={(e) => setFloodlit(e.target.checked)} style={{ width: 'auto' }} />
        Floodlit
      </label>
      {create.error && (
        <p style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 10 }}>
          {create.error instanceof ApiError ? create.error.message : 'Something went wrong.'}
        </p>
      )}
      <button className="btn" disabled={create.isPending || formats.length === 0}>
        {create.isPending ? 'Adding…' : 'Add pitch'}
      </button>
    </form>
  );
}
