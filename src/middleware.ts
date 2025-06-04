import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();

  // Use the standard initialization for createMiddlewareClient
  const supabase = createMiddlewareClient({ req, res });

  console.log('Middleware: Checking session for path', req.nextUrl.pathname);
  console.log('Middleware: Request cookies:', req.cookies.getAll()); // Log all request cookies

  // Manually check for the Supabase session cookie value
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const projectRef = supabaseUrl ? new URL(supabaseUrl).hostname.split('.')[0] : null;
  const sessionCookieName = projectRef ? `sb-${projectRef}-auth-token` : null;
  const sessionCookieValue = sessionCookieName ? req.cookies.get(sessionCookieName)?.value : null;

  console.log('Middleware: Expected session cookie name:', sessionCookieName);
  console.log('Middleware: Found session cookie value:', sessionCookieValue);


  const {
    data: { session },
    error: sessionError // Capture potential session error
  } = await supabase.auth.getSession();

  if (sessionError) {
      console.error('Middleware: Error fetching session:', sessionError);
  }

  if (session) {
    console.log('Middleware: Session found for user ID', session.user.id);
    console.log('Middleware: Session data:', session);
  } else {
    console.log('Middleware: No session found by getSession()');
  }

  // If user is not signed in and the current path is not /auth/login or /auth/signup
  // redirect the user to /auth/login
  if (!session && !req.nextUrl.pathname.startsWith('/auth')) {
    console.log('Middleware: No session, redirecting to login');
    return NextResponse.redirect(new URL('/auth/login', req.url));
  }

  // If user is signed in and the current path is /auth/login, /auth/signup, or /
  // redirect the user to their dashboard based on user type
  if (session && (req.nextUrl.pathname.startsWith('/auth') || req.nextUrl.pathname === '/')) {
    console.log('Middleware: Session found on auth or root path, checking profile...');
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('user_type, full_name')
      .eq('id', session.user.id)
      .single();

    if (profileError) {
        console.error('Middleware: Error fetching profile:', profileError);
    }

    console.log('Middleware: Fetched profile data:', profile);

    // Ensure profile is complete before redirecting to dashboard
    if (!profile?.user_type || !profile?.full_name) {
         console.log('Middleware: Profile incomplete, redirecting to complete-profile');
         return NextResponse.redirect(new URL('/auth/complete-profile', req.url));
    }

    // Profile is complete, redirect to dashboard
    if (profile.user_type === 'WORKER') {
      console.log('Middleware: Profile complete (WORKER), redirecting to worker dashboard');
      return NextResponse.redirect(new URL('/worker/dashboard', req.url));
    } else {
      console.log('Middleware: Profile complete (TASKER), redirecting to tasker dashboard');
      return NextResponse.redirect(new URL('/tasker/dashboard', req.url));
    }
  }

  console.log('Middleware: Session found, path allowed, continuing');
  return res;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
}; 