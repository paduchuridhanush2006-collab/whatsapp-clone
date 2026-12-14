import { Navigate, Route, Routes } from 'react-router-dom';

import Landing from './pages/Landing.jsx';
import ShellPreview from './pages/ShellPreview.jsx';

/**
 * Application routes.
 *
 * Phase 1 defines the public entry points only:
 *   /      — product landing page with live system status
 *   /app   — messaging shell preview (UI scaffold)
 *
 * Auth routes (/login, /signup, /forgot-password, /reset-password) and real
 * conversations arrive in Phases 2 and 4. Unknown URLs fall back to /.
 */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/app" element={<ShellPreview />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
