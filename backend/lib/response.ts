import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { MissingDatabaseConfig } from './supabase';

const privateHeaders = { 'Cache-Control': 'private, no-store' };

export function success(data: unknown, cacheControl?: string) {
  const headers = cacheControl ? { 'Cache-Control': cacheControl } : privateHeaders;
  return NextResponse.json({ data }, { headers });
}

export function failure(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: privateHeaders });
}

export function queryResponse(
  result: { data: unknown; error: { code: string; message: string } | null },
  cacheControl?: string,
) {
  if (!result.error) return success(result.data, cacheControl);
  const { code, message } = result.error;
  if (/^PT(400|401|403|404|409)$/.test(code)) return failure(Number(code.slice(2)), message);
  if (code === '42501') return failure(401, 'Sign in to continue.');
  if (code === '23505' || code === '40001' || code === '40P01')
    return failure(409, 'State changed. Please retry.');
  if (code === '23514' || code === '23502') return failure(400, 'Check the submitted fields.');
  console.error('Database request failed', code);
  return failure(503, 'MindLoop data is temporarily unavailable.');
}

export function handleError(error: unknown) {
  if (error instanceof ZodError)
    return failure(400, error.issues[0]?.message ?? 'Check the submitted fields.');
  if (error instanceof SyntaxError) return failure(400, 'Send a valid JSON body.');
  if (error instanceof MissingDatabaseConfig) return failure(503, error.message);
  console.error('MindLoop API error', error instanceof Error ? error.name : 'Unknown error');
  return failure(503, 'MindLoop is temporarily unavailable.');
}
