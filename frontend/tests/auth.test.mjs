/**
 * Phase 4 auth tests — run with:  node --test frontend/tests/
 *
 * Covers the auth service layer: the Supabase Auth adapter (against a stub
 * client exercising the exact supabase-js call contract) and the labelled
 * demo adapter (memory storage).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createDemoAuthService,
  createSupabaseAuthService,
} from '../src/services/authService.js';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

/** Minimal supabase-js v2 stub: chainable query builder + auth methods. */
function stubClient(overrides = {}) {
  const calls = { auth: [], queries: [] };
  const builder = (table, result = { data: null, error: null }) => {
    const state = { table, op: null, args: [] };
    const chain = {
      select() {
        state.op = 'select';
        return chain;
      },
      eq(_col, val) {
        state.args.push(['eq', val]);
        return chain;
      },
      upsert(row) {
        state.op = 'upsert';
        state.args.push(['upsert', row]);
        calls.queries.push(state);
        return Promise.resolve(result);
      },
      maybeSingle() {
        calls.queries.push(state);
        return Promise.resolve(result);
      },
    };
    return chain;
  };

  const client = {
    calls,
    auth: {
      signUp: async (args) => {
        calls.auth.push(['signUp', args]);
        return (
          overrides.signUp?.(args) ?? {
            data: { user: { id: 'u1', email: args.email }, session: { user: { id: 'u1', email: args.email } } },
            error: null,
          }
        );
      },
      signInWithPassword: async (args) => {
        calls.auth.push(['signInWithPassword', args]);
        return (
          overrides.signIn?.(args) ?? {
            data: { user: { id: 'u1', email: args.email }, session: {} },
            error: null,
          }
        );
      },
      signOut: async () => {
        calls.auth.push(['signOut']);
        return overrides.signOut?.() ?? { error: null };
      },
      resetPasswordForEmail: async (email, opts) => {
        calls.auth.push(['resetPasswordForEmail', email, opts]);
        return overrides.resetPasswordForEmail?.(email, opts) ?? { error: null };
      },
      resend: async (args) => {
        calls.auth.push(['resend', args]);
        return { error: null };
      },
      updateUser: async (args) => {
        calls.auth.push(['updateUser', args]);
        return overrides.updateUser?.(args) ?? { data: { user: {} }, error: null };
      },
      getUser: async () =>
        overrides.getUser?.() ?? { data: { user: { id: 'u1', email: 'a@b.c' } }, error: null },
      getSession: async () =>
        overrides.getSession?.() ?? {
          data: { session: { user: { id: 'u1', email: 'a@b.c' } } },
          error: null,
        },
      onAuthStateChange: (cb) => {
        calls.auth.push(['onAuthStateChange']);
        overrides._authCb?.(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => calls.auth.push(['unsubscribe']),
            },
          },
        };
      },
    },
    from: (table) => {
      if (overrides.from) return overrides.from(table, builder);
      return builder(table, overrides.tableResult ?? { data: null, error: null });
    },
  };
  return client;
}

/* ------------------------------------------------------------------ */
/* Demo adapter                                                        */
/* ------------------------------------------------------------------ */

test('demo: signUp signs the user in and never stores the password', async () => {
  const storage = memoryStorage();
  const svc = createDemoAuthService(storage);
  const seen = [];
  svc.onAuthChange((u) => seen.push(u));

  const result = await svc.signUp({ name: 'Ada', email: 'ada@example.com', password: 'hunter2xx' });
  assert.equal(result.needsEmailVerification, false);
  assert.equal(result.user.name, 'Ada');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].user.email, 'ada@example.com');

  const stored = storage._map.get('cipher.session');
  assert.ok(stored);
  assert.ok(!stored.includes('hunter2xx'), 'password must never reach storage');
  assert.ok(!JSON.parse(stored).password, 'stored object has no password field');
});

test('demo: session survives a new service instance (reload) and signOut clears it', async () => {
  const storage = memoryStorage();
  const a = createDemoAuthService(storage);
  await a.signIn('ada@example.com', 'ignored');
  assert.equal((await a.getSession()).user.email, 'ada@example.com');

  const b = createDemoAuthService(storage);
  assert.equal((await b.getSession()).user.email, 'ada@example.com');

  await b.signOut();
  assert.equal(await b.getSession(), null);
});

test('demo: updateProfile persists name and about', async () => {
  const storage = memoryStorage();
  const svc = createDemoAuthService(storage);
  await svc.signIn('ada@example.com', 'x');
  const user = await svc.updateProfile({ name: 'Ada L.', about: 'notes' });
  assert.equal(user.name, 'Ada L.');
  assert.equal((await svc.getSession()).user.about, 'notes');
});

/* ------------------------------------------------------------------ */
/* Supabase adapter                                                    */
/* ------------------------------------------------------------------ */

test('supabase: signUp sends display_name metadata and email redirect', async () => {
  const client = stubClient();
  const svc = createSupabaseAuthService(client);
  const result = await svc.signUp({ name: 'Ada', email: 'ada@example.com', password: 'p' });

  assert.equal(result.needsEmailVerification, false);
  assert.equal(result.user.name, 'Ada');
  const [, args] = client.calls.auth[0];
  assert.equal(args.options.data.display_name, 'Ada');
  assert.ok(args.options.emailRedirectTo.endsWith('/login'));
});

test('supabase: signUp without a session means email verification is required', async () => {
  const client = stubClient({
    signUp: () => ({ data: { user: { id: 'u1', email: 'a@b.c' }, session: null }, error: null }),
  });
  const svc = createSupabaseAuthService(client);
  const result = await svc.signUp({ name: 'A', email: 'a@b.c', password: 'p' });
  assert.equal(result.needsEmailVerification, true);
  assert.equal(result.user, null);
});

test('supabase: credential and confirmation errors are mapped to friendly text', async () => {
  const client = stubClient({
    signIn: () => ({ data: {}, error: { message: 'Invalid login credentials' } }),
  });
  const svc = createSupabaseAuthService(client);
  await assert.rejects(() => svc.signIn('a@b.c', 'wrong'), /Wrong email or password/);

  const client2 = stubClient({
    signIn: () => ({ data: {}, error: { message: 'Email not confirmed' } }),
  });
  const svc2 = createSupabaseAuthService(client2);
  await assert.rejects(() => svc2.signIn('a@b.c', 'x'), /confirm your email/i);
});

test('supabase: sendPasswordReset passes the recovery redirect', async () => {
  const client = stubClient();
  const svc = createSupabaseAuthService(client);
  await svc.sendPasswordReset('a@b.c');
  const [name, email, opts] = client.calls.auth[0];
  assert.equal(name, 'resetPasswordForEmail');
  assert.equal(email, 'a@b.c');
  assert.ok(opts.emailRedirectTo.endsWith('/reset-password'));
});

test('supabase: updatePassword calls updateUser with only the password', async () => {
  const client = stubClient();
  const svc = createSupabaseAuthService(client);
  await svc.updatePassword('new-secret-9');
  const [name, args] = client.calls.auth[0];
  assert.equal(name, 'updateUser');
  assert.deepEqual(args, { password: 'new-secret-9' });
});

test('supabase: updateProfile upserts the profiles row and returns the app user', async () => {
  const client = stubClient();
  const svc = createSupabaseAuthService(client);
  const user = await svc.updateProfile({ name: 'Ada L.', about: 'hi' });

  assert.deepEqual(user, { id: 'u1', email: 'a@b.c', name: 'Ada L.', about: 'hi' });
  const upsert = client.calls.queries.find((q) => q.op === 'upsert');
  assert.ok(upsert, 'profiles.upsert was called');
  assert.deepEqual(upsert.args[0][1], {
    id: 'u1',
    display_name: 'Ada L.',
    about: 'hi',
  });
});

test('supabase: getSession maps the profile row onto the app user', async () => {
  const client = stubClient({
    from: (table, builder) =>
      table === 'profiles'
        ? builder(table, { data: { display_name: 'From DB', about: 'bio' }, error: null })
        : builder(table),
  });
  const svc = createSupabaseAuthService(client);
  const session = await svc.getSession();
  assert.equal(session.user.name, 'From DB');
  assert.equal(session.user.about, 'bio');
});

test('supabase: onAuthChange delivers sign-in, sign-out and recovery events', async () => {
  let authCb = null;
  const client = stubClient({
    _authCb: (cb) => {
      authCb = cb;
    },
    from: (table, builder) =>
      table === 'profiles'
        ? builder(table, { data: { display_name: 'N', about: '' }, error: null })
        : builder(table),
  });
  const svc = createSupabaseAuthService(client);
  const seen = [];
  const unsub = svc.onAuthChange((p) => seen.push(p));

  authCb('SIGNED_IN', { user: { id: 'u9', email: 'x@y.z' } });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(seen[0].user.id, 'u9');
  assert.equal(seen[0].user.name, 'N');

  authCb('SIGNED_OUT', null);
  assert.equal(seen[1], null);

  authCb('PASSWORD_RECOVERY', { user: { id: 'u9', email: 'x@y.z' } });
  assert.equal(seen[2].recovery, true);

  unsub();
  assert.ok(client.calls.auth.some(([n]) => n === 'unsubscribe'));
});

test('supabase: auth errors from signOut propagate', async () => {
  const client = stubClient({
    signOut: () => ({ error: { message: 'network down' } }),
  });
  const svc = createSupabaseAuthService(client);
  await assert.rejects(() => svc.signOut(), /network down/);
});
