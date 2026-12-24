import { notFound, redirect } from 'next/navigation';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { RESERVED, SLUG_RE, validProjectSlug } from '@/lib/slugs';
import { projectPath } from '@/lib/panel';
import Brand from '@/components/ui/brand';
import SignIn from '@/components/access/sign-in';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Entra en tu proyecto · Visor de interiorismo', robots: { index: false } };

// /<estudio>/<proyecto>/entrar: acceso de los clientes invitados.
export default async function Page({ params, searchParams }: { params: Promise<{ studio: string; project: string }>; searchParams: Promise<{ error?: string }> }) {
  const { studio, project } = await params;
  if (RESERVED.has(studio) || !SLUG_RE.test(studio) || !validProjectSlug(project)) notFound();
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) notFound();

  const [gate, { data: { user } }, { error }] = await Promise.all([
    sb.rpc('project_gate', { studio_slug: studio, project_slug: project }), sb.auth.getUser(), searchParams,
  ]);
  if (gate.error) throw gate.error;
  const path = projectPath(studio, project);
  if (!gate.data) redirect(path); // ya tiene acceso, o no existe: lo resuelve el propio proyecto
  const other = user && !user.is_anonymous ? user.email : null;

  return (
    <div className="plain access-form">
      <header><Brand /></header>
      <main>
        {other && <p className="warn">Has entrado como <b>{other}</b>, pero ese correo no está invitado a este proyecto. Usa el correo al que te escribió el estudio.</p>}
        <SignIn cfg={cfg} next={path} title="Entra en tu proyecto" lead={`${gate.data} te ha dado acceso. Entra con tu correo y tu contraseña.`} expired={!!error} firstTime />
      </main>
    </div>
  );
}
