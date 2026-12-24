import { notFound, redirect } from 'next/navigation';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { CNAME_TARGET } from '@/lib/domains';
import { RESERVED, SLUG_RE } from '@/lib/slugs';
import Brand from '@/components/ui/brand';
import DomainForm from './domain-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ajustes del estudio · Visor de interiorismo' };

// /<estudio>/admin/ajustes: dominio propio del estudio. Solo miembros; lo cambia el propietario.
export default async function Page({ params }: { params: Promise<{ studio: string }> }) {
  const { studio } = await params;
  if (RESERVED.has(studio) || !SLUG_RE.test(studio)) notFound();
  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) notFound();

  const { data: { user } } = await sb.auth.getUser();
  if (!user || user.is_anonymous) redirect('/iniciar-sesion');
  const { data: st, error: readError } = await sb.from('studios').select('id,name,slug').eq('slug', studio).maybeSingle();
  if (readError) throw readError; // un fallo de lectura no es lo mismo que «no existe»
  if (!st) notFound(); // RLS: solo devuelve el estudio si eres miembro

  const [{ data: member }, { data: row, error }] = await Promise.all([
    sb.from('studio_members').select('role').eq('studio_id', st.id).eq('user_id', user.id).maybeSingle(),
    sb.from('studio_domains').select('domain,active').eq('studio_id', st.id).maybeSingle(),
  ]);

  return (
    <main className="panel">
      <div className="top"><Brand /></div>
      <p><a href={`/${st.slug}/admin`}>Volver al panel</a></p>
      <h1>Ajustes de {st.name}</h1>
      <h2>Dominio propio</h2>
      {error
        ? <p className="mut">Esta opción todavía no está disponible.</p>
        : <DomainForm cfg={cfg} studioId={st.id} initial={row} isOwner={member?.role === 'owner'} cnameTarget={CNAME_TARGET} />}
    </main>
  );
}
