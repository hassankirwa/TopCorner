import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';

export default function Login() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [identifier, setIdentifier] = useState('admin@topcorner.test');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const me = await signIn(identifier.trim(), password);
      nav(me.roles.includes('PLATFORM_ADMIN') ? '/admin' : '/owner', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={styles.wrap}>
      <form onSubmit={submit} className="card" style={styles.card}>
        <div style={styles.logo}>⚽</div>
        <h1 style={styles.brand}>
          TOP<span style={{ color: 'var(--accent)' }}>CORNER</span>
        </h1>
        <p className="muted" style={{ marginTop: 4, marginBottom: 22 }}>
          Owner &amp; admin console
        </p>

        <div className="field">
          <span className="label">Email or phone</span>
          <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <span className="label">Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>

        {error && <p style={{ color: 'var(--danger)', fontSize: 13, margin: '4px 0 12px' }}>{error}</p>}

        <button className="btn" style={{ width: '100%' }} disabled={busy}>
          {busy ? 'Signing in…' : 'Continue'}
        </button>
        <p className="muted" style={{ fontSize: 12, marginTop: 16, textAlign: 'center' }}>
          admin@topcorner.test · owner@topcorner.test — Password123!
        </p>
      </form>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrap: { minHeight: '100%', display: 'grid', placeItems: 'center', padding: 24 },
  card: { width: 360, maxWidth: '100%', textAlign: 'left' },
  logo: {
    width: 56,
    height: 56,
    borderRadius: 16,
    background: 'var(--accent)',
    display: 'grid',
    placeItems: 'center',
    fontSize: 28,
    marginBottom: 16,
  },
  brand: { fontSize: 34, letterSpacing: 1 },
};
