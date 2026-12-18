import { NextResponse } from 'next/server';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

// Vuelta del enlace mágico de Supabase: canjea el código por la sesión y entra al panel.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') ?? '/iniciar-sesion';
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/iniciar-sesion';
  const sb = await serverSupabase();
  if (code && sb) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  return NextResponse.redirect(new URL('/iniciar-sesion?error=enlace', url.origin));
}
