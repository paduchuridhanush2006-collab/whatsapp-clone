import { Navigate, useLocation } from 'react-router-dom';

import { useAuth } from '../context/AuthContext.jsx';
import Spinner from './Spinner.jsx';

/** ProtectedRoute — requires an authenticated session (Phase 4: Supabase). */
export function ProtectedRoute({ children }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <Spinner fullPage label="Loading session…" />;
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

/** GuestOnly — keeps signed-in users off the auth screens. */
export function GuestOnly({ children }) {
  const { status } = useAuth();

  if (status === 'loading') return <Spinner fullPage label="Loading session…" />;
  if (status === 'authenticated') return <Navigate to="/app" replace />;
  return children;
}
