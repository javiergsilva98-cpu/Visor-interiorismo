import { notFound, redirect } from 'next/navigation';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { RESERVED, SLUG_RE } from '@/lib/slugs';
import Projects from './projects';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Panel del estudio · Visor de interiorismo' };

// /<estudio>: panel privado del estudio (solo miembros). A cualquier otro se le muestra 404.
export default async function Page({ params }: { params: Promise<{ studio: string }> }) {
  const { studio } = await params;
  if (RESERVED.has(studio) || !SLUG_RE.test(studio)) notFound();
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) notFound();

  const { data: { user } } = await sb.auth.getUser();
  if (!user || user.is_anonymous) redirect('/iniciar-sesion');

  const { data: st } = await sb.from('studios').select('id,name,slug').eq('slug', studio).maybeSingle();
  if (!st) notFound(); // RLS: solo devuelve el estudio si eres miembro

  const { data: projects } = await sb.from('projects')
    .select('id,slug,title,published,updated_at').eq('studio_id', st.id).order('updated_at', { ascending: false });

  // Aprobaciones pendientes: la última versión de cada cliente que el estudio aún no ha contestado.
  const { data: approvals } = await sb.from('approvals')
    .select('project_id,user_id,version,status').in('project_id', (projects ?? []).map((p) => p.id))
    .order('version', { ascending: false }).limit(1000);
  const seen = new Set<string>();
  const pending: Record<string, number> = {};
  for (const a of approvals ?? []) {
    const key = `${a.project_id}|${a.user_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (a.status === 'new') pending[a.project_id] = (pending[a.project_id] ?? 0) + 1;
  }

  return (
    <main>
      <div className="proj">
        <div><h1>{st.name}</h1><p className="mut">{user.email}</p></div>
        <form action="/cerrar-sesion" method="post"><button>Cerrar sesión</button></form>
      </div>
      <Projects cfg={cfg} studio={st} initial={projects ?? []} pending={pending} />
    </main>
  );
}
