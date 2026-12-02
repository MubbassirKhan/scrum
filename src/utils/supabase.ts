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
