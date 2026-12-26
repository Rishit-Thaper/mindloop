import { NextRequest, NextResponse } from 'next/server';
import { database } from '../../../../lib/supabase';
import { failure, handleError } from '../../../../lib/response';

export async function GET(request: NextRequest) {
  try {
    const client = await database();
    const isNative = request.nextUrl.searchParams.get('platform') === 'native';
    const origin = isNative
      ? request.nextUrl.origin
      : (process.env.MINDLOOP_API_ORIGIN ?? request.nextUrl.origin);
    // Keep the callback URL free of extra query params so Supabase exact-match allowlists succeed.
    const callback = new URL('/api/auth/callback', origin);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callback.toString() },
    });
    if (error || !data.url) return failure(503, 'Google sign-in is temporarily unavailable.');
    const response = NextResponse.redirect(data.url);
    if (isNative) {
      response.cookies.set('mindloop_oauth_native', '1', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 600,
        path: '/',
      });
    } else {
      response.cookies.delete('mindloop_oauth_native');
    }
    return response;
  } catch (error) {
    return handleError(error);
  }
}
