import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';

// Use createClientComponentClient for the client-side Supabase instance
export const supabase = createClientComponentClient(); 