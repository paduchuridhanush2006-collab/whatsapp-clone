/**
 * Supabase client (Phase 4).
 *
 * Configuration is build-time and PUBLIC (the anon key is designed to be
 * shipped to browsers — RLS is the security boundary). The service-role key
 * must never appear in frontend code or env vars.
 *
 * If VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set, the app runs in
 * clearly-labelled "Demo mode" (see services/authService.js) and the UI says so.
 */
import { createClient } from '@supabase/supabase-js';

// Vite injects import.meta.env at build time; plain Node (tests) has none.
const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const url = env.VITE_SUPABASE_URL || '';
const anonKey = env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        // Sessions live in localStorage; passwords are never stored anywhere.
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true, // handles recovery/verification links
      },
    })
  : null;
