import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://xiykuairoejwvrkukfyv.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhpeWt1YWlyb2Vqd3Zya3VrZnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjA3NjEsImV4cCI6MjEwODkzNjc2MX0.jwlY_ZEr1MLOBdZ4simR-oZW_IDR8WIol3NQsunGSXk';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

// Guard against retired legacy project environment variables during deployment transitions
const isRetiredProject = rawUrl.includes('wrsvddefefzulpbsejbj');

const supabaseUrl = !rawUrl || isRetiredProject ? DEFAULT_SUPABASE_URL : rawUrl;
const supabaseAnonKey = !rawKey || isRetiredProject ? DEFAULT_SUPABASE_ANON_KEY : rawKey;

/** Shared Supabase client configured with persistent browser sessions and automatic token refresh. */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export default supabase;
