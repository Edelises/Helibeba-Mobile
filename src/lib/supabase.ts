import { createBrowserClient } from '@supabase/ssr';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Browser client — session stored in cookies (managed by @supabase/ssr).
// Same Supabase project as frontend/ and iOS App/.
export const createClient = () =>
  createBrowserClient(supabaseUrl, supabaseAnonKey);

export const supabase = createClient();
