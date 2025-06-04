import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');

  if (code) {
    const supabase = createRouteHandlerClient({ cookies });
    const { data: { session }, error: sessionError } = await supabase.auth.exchangeCodeForSession(code);

    if (sessionError) {
      console.error('Error exchanging code for session:', sessionError);
      // Redirect to an error page or home page
      return NextResponse.redirect(`${requestUrl.origin}/auth/error`); // Assuming an error page or redirecting to home
    }

    if (session) {
      // Session is established, now check profile completeness
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id, user_type')
        .eq('id', session.user.id)
        .single();

      if (profileError || !profile || !profile.user_type) {
        // Profile is incomplete or not found, redirect to complete profile page
        console.log('Profile incomplete after email confirmation, redirecting to complete-profile');
        return NextResponse.redirect(`${requestUrl.origin}/auth/complete-profile`);
      } else {
        // Profile is complete, redirect to appropriate dashboard
        console.log('Profile complete after email confirmation, redirecting to dashboard');
        if (profile.user_type === 'worker') {
          return NextResponse.redirect(`${requestUrl.origin}/worker/dashboard`);
        } else if (profile.user_type === 'tasker') {
          return NextResponse.redirect(`${requestUrl.origin}/tasker/dashboard`);
        } else {
          // Default redirect if user_type is unexpected
          return NextResponse.redirect(`${requestUrl.origin}/`);
        }
      }
    }
  }

  // If no code or session, redirect to home or login
  return NextResponse.redirect(`${requestUrl.origin}/auth/login`); // Redirect to login if callback somehow reached without code/session
} 