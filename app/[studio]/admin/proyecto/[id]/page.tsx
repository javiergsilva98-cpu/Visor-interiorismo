import { notFound } from 'next/navigation';
import { requireStudio } from '@/lib/studio-page';
import ProjectEditor from '@/components/project/editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Proyecto · Visor de interiorismo' };

// /<estudio>/admin/proyecto/nuevo y /<estudio>/admin/proyecto/<id>. Los datos los lee el navegador con la sesión del estudio (RLS).
export default async function Page({ params }: { params: Promise<{ studio: string; id: string }> }) {
  const { studio, id } = await params;
  const { cfg, sb, studio: st } = await requireStudio(studio);
  if (id !== 'nuevo') {
    if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
    const { data, error } = await sb.from('projects').select('id').eq('id', id).eq('studio_id', st.id).maybeSingle();
    if (error) throw error;
    if (!data) notFound();
  }
  return <ProjectEditor key={id} cfg={cfg} studio={st} id={id === 'nuevo' ? null : id} />;
}
