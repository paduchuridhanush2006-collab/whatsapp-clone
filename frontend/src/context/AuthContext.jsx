import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { CURRENT_USER } from '../services/mockData.js';

/**
 * AuthContext — session state and auth operations.
 *
 * ⚠️ The adapter below is a PREVIEW implementation (Phase 2) so the UI can be
 * exercised end-to-end. Phase 4 replaces the bodies of signIn/signUp/signOut/
 * resetPassword with Supabase Auth calls — the interface stays identical.
 *
 * Privacy note: this mock stores only the user profile in localStorage
 * (key `cipher.session`) to survive reloads. It never reads or stores
 * passwords — form values are validated and discarded.
 */

const STORAGE_KEY = 'cipher.session';
const AuthContext = createContext(null);

function loadSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

function saveSession(user) {
  try {
    if (user) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable — session becomes in-memory only */
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'authenticated' | 'anonymous'

  useEffect(() => {
    const existing = loadSession();
    setUser(existing);
    setStatus(existing ? 'authenticated' : 'anonymous');
  }, []);

  const signIn = useCallback(async (email) => {
    // TODO(Phase 4): supabase.auth.signInWithPassword({ email, password })
    const sessionUser = {
      ...CURRENT_USER,
      email: email.trim(),
      name: loadSession()?.name ?? CURRENT_USER.name,
      about: loadSession()?.about ?? CURRENT_USER.about,
    };
    saveSession(sessionUser);
    setUser(sessionUser);
    setStatus('authenticated');
    return sessionUser;
  }, []);

  const signUp = useCallback(async ({ name, email }) => {
    // TODO(Phase 4): supabase.auth.signUp({ email, password, options: { data: { name } } })
    const sessionUser = {
      ...CURRENT_USER,
      name: name.trim(),
      email: email.trim(),
    };
    saveSession(sessionUser);
    setUser(sessionUser);
    setStatus('authenticated');
    return sessionUser;
  }, []);

  const signOut = useCallback(async () => {
    // TODO(Phase 4): supabase.auth.signOut()
    saveSession(null);
    setUser(null);
    setStatus('anonymous');
  }, []);

  const resetPassword = useCallback(async (email) => {
    // TODO(Phase 4): supabase.auth.resetPasswordForEmail(email)
    return { email: email.trim() };
  }, []);

  const updateProfile = useCallback((patch) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      saveSession(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ user, status, signIn, signUp, signOut, resetPassword, updateProfile }),
    [user, status, signIn, signUp, signOut, resetPassword, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
