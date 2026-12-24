import { redirect } from 'next/navigation';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { safePath, signInPath } from '@/lib/safe-path';
import Brand from '@/components/ui/brand';
import NewPassword from '@/components/access/new-password';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tu contraseña · Visor de interiorismo', robots: { index: false } };

// /contrasena: crear o cambiar la contraseña. Solo con sesión iniciada (se llega desde el enlace del correo o desde el panel).
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const to = safePath(typeof next === 'string' ? next : null);
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) throw new Error('Falta la configuración de Supabase');
  const { data: { user } } = await sb.auth.getUser();
  if (!user?.email || user.is_anonymous) redirect(signInPath(to));

  return (
    <div className="plain access-form">
      <header><Brand /></header>
      <main><NewPassword cfg={cfg} email={user.email} next={to} change={!!user.user_metadata?.has_password} /></main>
    </div>
  );
}
