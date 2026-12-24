import { redirect } from 'next/navigation';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import Brand from '@/components/ui/brand';
import LoginForm from './login-form';
import CreateStudio from './create-studio';
import Showcase from './showcase';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Acceso para estudios · Visor de interiorismo' };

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
  const { error } = await searchParams;

  return (
    <div className="access">
      <header><Brand /></header>
      <main>
        {signedIn ? (
          <>
            <h1>Crea tu estudio</h1>
            <p className="lead">Es lo último antes de subir tu primer proyecto.</p>
            <CreateStudio cfg={cfg} />
            <form action="/cerrar-sesion" method="post" className="foot">Has entrado como {user!.email}. <button className="link">Usar otra cuenta</button></form>
          </>
        ) : <LoginForm cfg={cfg} expired={!!error} />}
      </main>
      <Showcase />
    </div>
  );
}
