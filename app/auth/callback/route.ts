import { NextResponse } from 'next/server';
import { safePath, signInPath } from '@/lib/safe-path';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

// Vuelta del enlace del correo: canjea el código por la sesión y pasa a crear la contraseña.
// El enlace solo se pide la primera vez o si se ha olvidado; el resto de veces se entra con contraseña.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const next = safePath(url.searchParams.get('next'));
  const sb = await serverSupabase();
  if (code && sb) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(`/contrasena?next=${encodeURIComponent(next)}`, url.origin));
  }
  return NextResponse.redirect(new URL(`${signInPath(next)}?error=enlace`, url.origin));
}
