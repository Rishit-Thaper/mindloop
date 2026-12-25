import { NextRequest, NextResponse } from 'next/server';
import { database } from '../../../../lib/supabase';
import { failure, handleError } from '../../../../lib/response';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (!code) return failure(400, 'Google sign-in was cancelled or could not be completed.');
  try {
    const client = await database();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) return failure(401, 'The sign-in session expired. Please try again.');
    const returnUrl =
      process.env.MINDLOOP_AUTH_RETURN_URL ?? new URL('/api/me', request.nextUrl.origin);
    return NextResponse.redirect(returnUrl);
  } catch (error) {
    return handleError(error);
  }
}
