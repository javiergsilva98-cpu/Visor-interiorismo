import { NextResponse } from 'next/server';
import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const sb = await serverSupabase();
  await sb?.auth.signOut();
  return NextResponse.redirect(new URL('/iniciar-sesion', req.url), { status: 303 });
}
