import { redirect } from 'next/navigation';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import Brand from '@/components/ui/brand';
import SignIn from '@/components/access/sign-in';
import { projectPath } from '@/lib/panel';
import CreateStudio from './create-studio';
import Showcase from './showcase';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Iniciar sesión · Visor de interiorismo' };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) throw new Error('Falta la configuración de Supabase');

  const { data: { user } } = await sb.auth.getUser();
  const signedIn = !!user && !user.is_anonymous;
  if (signedIn) {
    const { data: studios, error } = await sb.from('studios').select('slug').order('created_at').limit(1);
    if (error) throw error; // sin esto, un fallo de lectura parecería «no tienes estudio»
    if (studios[0]) redirect(`/${studios[0].slug}/admin`);
  }
  type Mine = { studio_slug: string; studio_name: string; project_slug: string; title: string };
  let mine: Mine[] = []; // proyectos a los que le han invitado como cliente
  if (signedIn) {
    const r = await sb.rpc('my_client_projects');
    if (r.error) throw r.error;
    mine = r.data as Mine[];
  }
  const { error } = await searchParams;

  return (
    <div className="access">
      <header><Brand /></header>
      <main>
        {mine.length > 0 ? (
          <>
            <h1>Tus proyectos</h1>
            <ul className="people">{mine.map((p) => (
              <li key={`${p.studio_slug}/${p.project_slug}`}><span>{p.title}<small>{p.studio_name}</small></span><a className="btn pri" href={projectPath(p.studio_slug, p.project_slug)}>Abrir</a></li>))}
            </ul>
            <form action="/cerrar-sesion" method="post" className="foot">Has entrado como {user!.email}. <button className="link">Cerrar sesión</button></form>
          </>
        ) : signedIn ? (
          <>
            <h1>Crea tu estudio</h1>
            <p className="lead">Es lo último antes de subir tu primer proyecto.</p>
            <CreateStudio cfg={cfg} />
            <form action="/cerrar-sesion" method="post" className="foot">Has entrado como {user!.email}. <button className="link">Usar otra cuenta</button></form>
          </>
        ) : <SignIn cfg={cfg} next="/iniciar-sesion" title="Entra en tu estudio" lead="Escribe tu correo y tu contraseña." expired={!!error} firstTime={false}
          foot={<>¿Aún no tienes acceso? <a href="/demoestudio/admin">Mira la demo del panel</a>.</>} />}
      </main>
      <Showcase />
    </div>
  );
}
