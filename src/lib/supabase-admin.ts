import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!serviceKey) {
  console.error('⚠️  SUPABASE_SERVICE_ROLE_KEY missing — falling back to anon key (RLS applies)');
}

// Server-side admin client — bypasses RLS. Use only in API routes.
export const supabaseAdmin = createClient(
  supabaseUrl,
  serviceKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);
