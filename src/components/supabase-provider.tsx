"use client";

import { createContext, useContext, useEffect, useState } from 'react';
import { createClientComponentClient, SupabaseClient } from '@supabase/auth-helpers-nextjs';
import { Session } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

interface SupabaseContextType {
  supabase: SupabaseClient;
  session: Session | null;
}

const SupabaseContext = createContext<SupabaseContextType | undefined>(undefined);

export function SupabaseProvider({
  children,
  initialSession,
}: { children: React.ReactNode; initialSession: Session | null }) {
  const [supabase] = useState(() => createClientComponentClient());
  const [session, setSession] = useState(initialSession);
  const router = useRouter();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      // Optional: Redirect logic based on session change if needed globally
      // For this specific issue, the middleware handles redirects based on profile completion
    });

    // Revalidate Next.js cache on auth state change to keep server components in sync
    // https://supabase.com/docs/guides/auth/auth-helpers/nextjs#refreshing-server-with-onauthstatechange
    const refreshListener = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (currentSession?.access_token !== session?.access_token) {
        router.refresh();
      }
    });

    return () => {
      subscription.unsubscribe();
      refreshListener.data.subscription.unsubscribe();
    };
  }, [router, supabase, session?.access_token]);

  return (
    <SupabaseContext.Provider value={{ supabase, session }}>
      {children}
    </SupabaseContext.Provider>
  );
}

export const useSupabase = () => {
  const context = useContext(SupabaseContext);
  if (context === undefined) {
    throw new Error('useSupabase must be used within a SupabaseProvider');
  }
  return context;
}; 