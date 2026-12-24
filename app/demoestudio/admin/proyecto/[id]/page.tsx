import ProjectEditor from '@/components/project/editor';

export const metadata = { title: 'Demo de proyecto · Visor de interiorismo' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectEditor key={id} cfg={null} studio={{ id: 'demo', slug: 'demoestudio', name: 'Demo Estudio' }} id={id === 'nuevo' ? null : id} />;
}
