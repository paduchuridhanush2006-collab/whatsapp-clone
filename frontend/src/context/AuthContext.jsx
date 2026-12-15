import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { getAuthService, isDemoMode } from '../services/authService.js';

/**
 * AuthContext — session state and auth operations (Phase 4).
 *
 * Backed by services/authService.js:
 *   - Supabase Auth (registration, email verification, login, logout,
 *     password recovery) when VITE_SUPABASE_URL/ANON_KEY are configured.
 *   - A clearly-labelled local "Demo mode" adapter otherwise.
 *
 * Passwords are never stored anywhere: they go straight to Supabase Auth
 * (or are discarded in demo mode).
 */

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'authenticated' | 'anonymous'
  const [recoveryMode, setRecoveryMode] = useState(false);
  const service = useMemo(() => getAuthService(), []);

  useEffect(() => {
    let cancelled = false;

    service
      .getSession()
      .then((session) => {
        if (cancelled) return;
        setUser(session?.user ?? null);
        setStatus(session?.user ? 'authenticated' : 'anonymous');
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
        setStatus('anonymous');
      });

    const unsubscribe = service.onAuthChange((payload) => {
      if (cancelled) return;
      if (payload?.recovery) {
        setRecoveryMode(true);
        setUser(payload.user);
        setStatus('authenticated');
        return;
      }
      setUser(payload?.user ?? null);
      setStatus(payload?.user ? 'authenticated' : 'anonymous');
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [service]);

  const signIn = useCallback(
    async (email, password) => {
      const { user: signedIn } = await service.signIn(email, password);
      setUser(signedIn);
      setStatus('authenticated');
      return signedIn;
    },
    [service],
  );

  const signUp = useCallback(
    async ({ name, email, password }) => {
      const result = await service.signUp({ name, email, password });
      if (result.user) {
        setUser(result.user);
        setStatus('authenticated');
      }
      return result; // { user, needsEmailVerification }
    },
    [service],
  );

  const signOut = useCallback(async () => {
    await service.signOut();
    setUser(null);
    setStatus('anonymous');
    setRecoveryMode(false);
  }, [service]);

  const sendPasswordReset = useCallback(
    (email) => service.sendPasswordReset(email),
    [service],
  );

  const updatePassword = useCallback(
    async (newPassword) => {
      await service.updatePassword(newPassword);
      setRecoveryMode(false);
    },
    [service],
  );

  const updateProfile = useCallback(
    async (patch) => {
      const next = await service.updateProfile(patch);
      setUser(next);
      return next;
    },
    [service],
  );

  const value = useMemo(
    () => ({
      user,
      status,
      mode: isDemoMode ? 'demo' : 'live',
      isDemo: isDemoMode,
      recoveryMode,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      updateProfile,
    }),
    [
      user,
      status,
      recoveryMode,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      updateProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
