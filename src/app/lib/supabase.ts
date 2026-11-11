import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://xiykuairoejwvrkukfyv.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhpeWt1YWlyb2Vqd3Zya3VrZnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjA3NjEsImV4cCI6MjEwODkzNjc2MX0.jwlY_ZEr1MLOBdZ4simR-oZW_IDR8WIol3NQsunGSXk';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export default supabase;
