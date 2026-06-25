import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/webhook(.*)',
]);

const isOnboardingRoute = createRouteMatcher(['/onboarding(.*)']);

export default clerkMiddleware(async (auth, request) => {
  const { userId, sessionClaims } = await auth();

  // Not signed in — protect non-public routes
  if (!userId && !isPublicRoute(request)) {
    await auth.protect();
    return;
  }

  // Signed-in user: check onboarding status
  if (userId) {
    const onboardingComplete =
      (sessionClaims?.metadata as Record<string, unknown>)?.onboardingComplete ?? false;

    // Allow onboarding route through regardless
    if (isOnboardingRoute(request)) {
      return NextResponse.next();
    }

    // If onboarding is not done, redirect to /onboarding
    if (!onboardingComplete && !isOnboardingRoute(request)) {
      return NextResponse.redirect(new URL('/onboarding', request.url));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!.*\\..*|_next).*)', '/', '/(api|trpc)(.*)'],
};
