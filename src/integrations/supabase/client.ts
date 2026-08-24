import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

// Default project configuration (used if environment variables are not injected)
const DEFAULT_SUPABASE_URL = "https://fvnooxlcmzmkbqbbyued.supabase.co";
const DEFAULT_SUPABASE_KEY = "sb_publishable_SW0GlpLD8rya-74XlWznxg_fCtXG6ZN";

const SUPABASE_URL = 
  import.meta.env.VITE_SUPABASE_URL || 
  DEFAULT_SUPABASE_URL;

const SUPABASE_PUBLISHABLE_KEY = 
  import.meta.env.VITE_SUPABASE_ANON_KEY || 
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 
  DEFAULT_SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  console.warn(
    '[ORCHIA Supabase] Configuration error: Missing Supabase URL or Anon Key. Please configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  );
}

export const supabase = createClient<Database>(
  SUPABASE_URL, 
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'orchia-auth-token',
    }
  }
);