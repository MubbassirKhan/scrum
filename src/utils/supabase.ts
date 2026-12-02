import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseKey) &&
  supabaseKey !== 'YOUR_SUPABASE_PUBLISHABLE_KEY';

export const supabase = createClient(
  supabaseUrl || 'https://uostvyohopuulrrqsxro.supabase.co',
  supabaseKey || 'placeholder-key'
);

/**
 * Isolated non-persisting client used by Admins when creating employee accounts
 * so the Admin's active session is not replaced.
 */
export function createIsolatedAuthClient() {
  return createClient(
    supabaseUrl || 'https://uostvyohopuulrrqsxro.supabase.co',
    supabaseKey || 'placeholder-key',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}
