import { notFound, redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { RESERVED, SLUG_RE } from '@/lib/slugs';

/** Acceso a las páginas privadas de un estudio: sin sesión, al inicio de sesión; si no eres miembro, 404. */
export async function requireStudio(studio: string) {
  if (RESERVED.has(studio) || !SLUG_RE.test(studio)) notFound();
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) notFound();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || user.is_anonymous) redirect('/iniciar-sesion');
  const { data: st, error } = await sb.from('studios').select('id,name,slug').eq('slug', studio).maybeSingle();
  if (error) throw error; // un fallo de lectura no es lo mismo que «no existe»
  if (!st) notFound(); // RLS: solo devuelve el estudio si eres miembro
  return { cfg, sb: sb as unknown as SupabaseClient, user, studio: st as { id: string; name: string; slug: string } };
}
