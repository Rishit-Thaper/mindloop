import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';

export class MissingDatabaseConfig extends Error {}

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new MissingDatabaseConfig('Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.');
  }
  return { url, key };
}

export function publicDatabase() {
  const { url, key } = config();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function database() {
  const { url, key } = config();
  const reqHeaders = await headers();
  const authHeader = reqHeaders.get('authorization');
  // Capacitor native WebViews cannot share cookies with Chrome Custom Tabs,
  // so accept a Bearer access token from native clients alongside web cookies.
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    return createClient(url, key, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (entries) => {
        for (const { name, value, options } of entries) jar.set(name, value, options);
      },
    },
  });
}
