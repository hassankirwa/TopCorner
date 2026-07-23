import { Navigate, Route, Routes } from 'react-router-dom';

import Shell from './components/Shell';
import { useAuth } from './auth/AuthContext';
import Login from './pages/Login';
import MyTurfs from './pages/owner/MyTurfs';
import NewTurf from './pages/owner/NewTurf';
import TurfDetail from './pages/owner/TurfDetail';
import Bookings from './pages/owner/Bookings';
import Overview from './pages/admin/Overview';
import AdminVenues from './pages/admin/Venues';
import AdminUsers from './pages/admin/Users';

function Loading() {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
      <span className="muted">Loading…</span>
    </div>
  );
}

function Require({ role, children }: { role: 'owner' | 'admin'; children: React.ReactNode }) {
  const { status, isAdmin, isOwner } = useAuth();
  if (status === 'loading') return <Loading />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;
  const allowed = role === 'admin' ? isAdmin : isOwner || isAdmin;
  if (!allowed) return <Navigate to={isAdmin ? '/admin' : '/owner'} replace />;
  return <>{children}</>;
}

function Home() {
  const { status, isAdmin } = useAuth();
  if (status === 'loading') return <Loading />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;
  return <Navigate to={isAdmin ? '/admin' : '/owner'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        path="/owner"
        element={
          <Require role="owner">
            <Shell section="owner" />
          </Require>
        }
      >
        <Route index element={<MyTurfs />} />
        <Route path="new" element={<NewTurf />} />
        <Route path="turf/:id" element={<TurfDetail />} />
        <Route path="bookings" element={<Bookings />} />
      </Route>

      <Route
        path="/admin"
        element={
          <Require role="admin">
            <Shell section="admin" />
          </Require>
        }
      >
        <Route index element={<Overview />} />
        <Route path="venues" element={<AdminVenues />} />
        <Route path="users" element={<AdminUsers />} />
      </Route>

      <Route path="/" element={<Home />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
