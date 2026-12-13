import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export type TypedSupabaseClient = SupabaseClient<Database>;

function initClient(): TypedSupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    console.warn('[CoachPulse] Supabase env vars missing; running in local-only mode.');
    return null;
  }

  try {
    return createClient<Database>(url, anonKey);
  } catch (error) {
    // createClient throws on a malformed URL.
    console.warn('[CoachPulse] Invalid Supabase configuration:', error);
    return null;
  }
}

export const supabase = initClient();
export const isSupabaseConfigured = supabase !== null;

/** Use inside data functions that cannot work without a backend. */
export function requireSupabase(): TypedSupabaseClient {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.');
  }
  return supabase;
}
