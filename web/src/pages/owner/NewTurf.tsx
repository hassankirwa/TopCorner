import { Link, useNavigate } from 'react-router-dom';

import { ApiError } from '../../api/client';
import { useCreateVenue } from '../../api/owner';
import VenueForm from '../../components/VenueForm';

export default function NewTurf() {
  const nav = useNavigate();
  const create = useCreateVenue();

  return (
    <div style={{ maxWidth: 720 }}>
      <Link to="/owner" className="muted" style={{ fontSize: 13 }}>
        ← Back to My Turfs
      </Link>
      <h1 style={{ fontSize: 30, margin: '8px 0 4px' }}>Add Turf</h1>
      <p className="muted" style={{ marginBottom: 20 }}>
        New turfs start as a draft and go live once a platform admin approves them.
      </p>

      <VenueForm
        submitLabel="Create turf"
        busy={create.isPending}
        error={create.error instanceof ApiError ? create.error.message : create.error ? 'Something went wrong.' : null}
        onSubmit={(payload) =>
          create.mutate(payload, {
            onSuccess: (v) => nav(`/owner/turf/${v.id}`, { replace: true }),
          })
        }
      />
    </div>
  );
}
