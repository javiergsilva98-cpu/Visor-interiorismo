import { redirect } from 'next/navigation';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import LoginForm from './login-form';
import CreateStudio from './create-studio';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Iniciar sesión · Visor de interiorismo' };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) return <main><h1>Acceso de estudios</h1><p className="mut">La base de datos todavía no está configurada.</p></main>;

  const { data: { user } } = await sb.auth.getUser();
  const signedIn = !!user && !user.is_anonymous;
  if (signedIn) {
    const { data: studios } = await sb.from('studios').select('slug').order('created_at').limit(1);
    if (studios?.[0]) redirect(`/${studios[0].slug}/admin`);
  }
  const { error } = await searchParams;

  return (
    <main>
      <h1>Acceso de estudios</h1>
      {signedIn ? (
        <>
          <p className="mut">Has entrado como {user!.email}. Aún no perteneces a ningún estudio.</p>
          <CreateStudio cfg={cfg} />
          <form action="/cerrar-sesion" method="post" style={{ marginTop: '1.5rem' }}><button>Cerrar sesión</button></form>
        </>
      ) : (
        <>
          <p className="mut">Te enviamos un enlace de acceso por email. Sin contraseñas.</p>
          {error && <p className="err">El enlace ha caducado o no es válido. Pide uno nuevo.</p>}
          <LoginForm cfg={cfg} />
        </>
      )}
    </main>
  );
}
