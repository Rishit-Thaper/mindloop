import { NextRequest, NextResponse } from 'next/server';
import { database } from '../../../../lib/supabase';
import { failure, handleError } from '../../../../lib/response';

export async function GET(request: NextRequest) {
  try {
    const client = await database();
    const origin = process.env.MINDLOOP_API_ORIGIN ?? request.nextUrl.origin;
    const callback = new URL('/api/auth/callback', origin);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callback.toString() },
    });
    if (error || !data.url) return failure(503, 'Google sign-in is temporarily unavailable.');
    return NextResponse.redirect(data.url);
  } catch (error) {
    return handleError(error);
  }
}
