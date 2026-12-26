import { NextRequest, NextResponse } from 'next/server';
import { database } from '../../../../lib/supabase';
import { failure, handleError } from '../../../../lib/response';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const isNative =
    request.nextUrl.searchParams.get('platform') === 'native' ||
    request.cookies.get('mindloop_oauth_native')?.value === '1';
  if (!code) return failure(400, 'Google sign-in was cancelled or could not be completed.');
  try {
    const client = await database();
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session) {
      return failure(401, 'The sign-in session expired. Please try again.');
    }
    if (isNative) {
      const hash = new URLSearchParams({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      }).toString();
      const response = NextResponse.redirect(`com.mindloop.app://auth#${hash}`);
      response.cookies.delete('mindloop_oauth_native');
      return response;
    }
    const returnUrl =
      process.env.MINDLOOP_AUTH_RETURN_URL ?? new URL('/api/me', request.nextUrl.origin);
    return NextResponse.redirect(returnUrl);
  } catch (error) {
    return handleError(error);
  }
}
