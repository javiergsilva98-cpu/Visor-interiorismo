import { notFound, redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { RESERVED, SLUG_RE } from '@/lib/slugs';
import { loadPanel } from '@/lib/panel';
import Panel from '@/components/panel/panel';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Panel del estudio · Visor de interiorismo' };

// /<estudio>/admin: panel privado del estudio (solo miembros). A cualquier otro se le muestra 404.
export default async function Page({ params }: { params: Promise<{ studio: string }> }) {
  const { studio } = await params;
  if (RESERVED.has(studio) || !SLUG_RE.test(studio)) notFound();
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) notFound();

  const { data: { user } } = await sb.auth.getUser();
  if (!user || user.is_anonymous) redirect('/iniciar-sesion');

  const { data: st, error } = await sb.from('studios').select('id,name,slug').eq('slug', studio).maybeSingle();
  if (error) throw error; // un fallo de lectura no es lo mismo que «no existe»
  if (!st) notFound(); // RLS: solo devuelve el estudio si eres miembro

  const [initial, { data: dom, error: noDomains }] = await Promise.all([
    loadPanel(sb as unknown as SupabaseClient, st),
    sb.from('studio_domains').select('domain,active').eq('studio_id', st.id).maybeSingle(),
  ]);
  // Sin supabase/domains.sql la consulta da error: el panel no enseña Ajustes y los enlaces son los de siempre.
  return <Panel cfg={cfg} studio={st} email={user.email ?? ''} initial={initial} domain={dom?.active ? dom.domain : null} settings={!noDomains} />;
}
