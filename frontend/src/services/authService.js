/**
 * Auth service (Phase 4) — the single auth interface the app consumes.
 *
 * Two complete adapters:
 *   - SupabaseAuthService  — real Supabase Auth (registration, email
 *     verification, login, logout, password recovery). Used when
 *     VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY are configured.
 *   - DemoAuthService     — local, clearly-labelled preview mode used ONLY
 *     when Supabase is not configured. It stores just the profile in
 *     localStorage and never touches passwords.
 *
 * Interface (both adapters):
 *   getSession()                      -> Promise<{ user: AppUser } | null>
 *   onAuthChange(cb(user|null))       -> unsubscribe()
 *   signUp({ name, email, password }) -> Promise<{ user?, needsEmailVerification }>
 *   signIn(email, password)           -> Promise<{ user }>
 *   signOut()                         -> Promise<void>
 *   sendPasswordReset(email)          -> Promise<void>
 *   updatePassword(newPassword)       -> Promise<void>   (recovery session)
 *   updateProfile({ name, about })    -> Promise<AppUser>
 *
 * AppUser = { id, email, name, about }
 */
import { supabase, isSupabaseConfigured } from './supabase.js';

const STORAGE_KEY = 'cipher.session';

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

function mapError(err) {
  if (!err) return null;
  const message = String(err.message ?? err);
  const e = new Error(message);
  e.code = err.code ?? null;
  return e;
}

function friendly(message) {
  const m = String(message).toLowerCase();
  if (m.includes('invalid login credentials')) return 'Wrong email or password.';
  if (m.includes('email not confirmed'))
    return 'Please confirm your email first — check your inbox for the verification link.';
  if (m.includes('user already registered') || m.includes('already registered'))
    return 'An account with this email already exists. Try signing in.';
  if (m.includes('password should be at least'))
    return 'Password is too short — use at least 8 characters.';
  if (m.includes('auth session missing') || m.includes('session'))
    return 'This link has expired or was already used. Request a new one.';
  return message;
}

/* ------------------------------------------------------------------ */
/* Live adapter — Supabase Auth                                        */
/* ------------------------------------------------------------------ */

export function createSupabaseAuthService(client) {
  async function fetchProfile(userId) {
    const { data, error } = await client
      .from('profiles')
      .select('display_name, about')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw mapError(error);
    return {
      name: data?.display_name ?? '',
      about: data?.about ?? '',
    };
  }

  function toAppUser(supaUser, profile) {
    return {
      id: supaUser.id,
      email: supaUser.email ?? '',
      name: profile?.name ?? supaUser.user_metadata?.display_name ?? '',
      about: profile?.about ?? '',
    };
  }

  return {
    kind: 'supabase',

    async getSession() {
      const { data, error } = await client.auth.getSession();
      if (error) throw mapError(error);
      if (!data?.session?.user) return null;
      let profile = null;
      try {
        profile = await fetchProfile(data.session.user.id);
      } catch {
        /* profile row may lag signup — fall back to metadata */
      }
      return { user: toAppUser(data.session.user, profile) };
    },

    onAuthChange(cb) {
      const { data } = client.auth.onAuthStateChange(async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          cb({ user: { id: session?.user?.id ?? 'recovery', email: session?.user?.email ?? '', name: '', about: '' }, recovery: true });
          return;
        }
        if (!session?.user) {
          cb(null);
          return;
        }
        let profile = null;
        try {
          profile = await fetchProfile(session.user.id);
        } catch {
          /* non-fatal */
        }
        cb({ user: toAppUser(session.user, profile) });
      });
      return () => data?.subscription?.unsubscribe();
    },

    async signUp({ name, email, password }) {
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: name },
          emailRedirectTo: `${globalThis.location?.origin ?? ''}/login`,
        },
      });
      if (error) throw new Error(friendly(error.message));
      // With confirmations enabled there is a user but no session yet.
      const needsEmailVerification = !data.session;
      return {
        needsEmailVerification,
        user: needsEmailVerification
          ? null
          : toAppUser(data.user, { name, about: '' }),
      };
    },

    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error(friendly(error.message));
      let profile = null;
      try {
        profile = await fetchProfile(data.user.id);
      } catch {
        /* non-fatal */
      }
      return { user: toAppUser(data.user, profile) };
    },

    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw mapError(error);
    },

    async getAccessToken() {
      const { data } = await client.auth.getSession();
      return data?.session?.access_token ?? null;
    },

    async sendPasswordReset(email) {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        emailRedirectTo: `${globalThis.location?.origin ?? ''}/reset-password`,
      });
      if (error) throw new Error(friendly(error.message));
    },

    async resendVerification(email) {
      const { error } = await client.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: `${globalThis.location?.origin ?? ''}/login` },
      });
      if (error) throw new Error(friendly(error.message));
    },

    async updatePassword(newPassword) {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) throw new Error(friendly(error.message));
    },

    async updateProfile({ name, about }) {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw mapError(userError);
      const id = userData.user.id;
      const { error } = await client
        .from('profiles')
        .upsert({ id, display_name: name, about });
      if (error) throw mapError(error);
      return { id, email: userData.user.email ?? '', name, about };
    },
  };
}

/* ------------------------------------------------------------------ */
/* Demo adapter — explicit preview mode, local only                    */
/* ------------------------------------------------------------------ */

const DEMO_USER = {
  id: 'me',
  email: 'you@example.com',
  name: 'You',
  about: 'Hey there! I am using Cipher.',
};

export function createDemoAuthService(storage = globalThis.localStorage) {
  function load() {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.id ? parsed : null;
    } catch {
      return null;
    }
  }
  function save(user) {
    try {
      if (user) storage.setItem(STORAGE_KEY, JSON.stringify(user));
      else storage.removeItem(STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
  }

  const listeners = new Set();

  return {
    kind: 'demo',

    async getSession() {
      const user = load();
      return user ? { user } : null;
    },

    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    async signUp({ name, email }) {
      const user = { ...DEMO_USER, name: name.trim(), email: email.trim() };
      save(user);
      listeners.forEach((cb) => cb({ user }));
      return { user, needsEmailVerification: false };
    },

    async signIn(email) {
      const existing = load();
      const user = {
        ...(existing ?? DEMO_USER),
        email: email.trim(),
        name: existing?.name ?? DEMO_USER.name,
        about: existing?.about ?? DEMO_USER.about,
      };
      save(user);
      listeners.forEach((cb) => cb({ user }));
      return { user };
    },

    async signOut() {
      save(null);
      listeners.forEach((cb) => cb(null));
    },

    async getAccessToken() {
      return null; // demo mode has no backend session
    },

    async sendPasswordReset() {
      /* demo: nothing to send — callers show a labelled success state */
    },

    async resendVerification() {
      /* demo: no emails exist in this mode */
    },

    async updatePassword() {
      /* demo: passwords do not exist in this mode */
    },

    async updateProfile({ name, about }) {
      const current = load() ?? { ...DEMO_USER };
      const user = { ...current, name: name.trim(), about: about.trim() };
      save(user);
      listeners.forEach((cb) => cb({ user }));
      return user;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Default instance                                                    */
/* ------------------------------------------------------------------ */

let defaultService = null;

export function getAuthService() {
  if (!defaultService) {
    defaultService = isSupabaseConfigured
      ? createSupabaseAuthService(supabase)
      : createDemoAuthService();
  }
  return defaultService;
}

export const isDemoMode = !isSupabaseConfigured;
