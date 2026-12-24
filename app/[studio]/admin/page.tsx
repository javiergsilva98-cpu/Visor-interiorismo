import { requireStudio } from '@/lib/studio-page';
import { loadPanel } from '@/lib/panel';
import Panel from '@/components/panel/panel';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Panel del estudio · Visor de interiorismo' };

// /<estudio>/admin: panel privado del estudio (solo miembros). A cualquier otro se le muestra 404.
export default async function Page({ params }: { params: Promise<{ studio: string }> }) {
  const { cfg, sb, user, studio } = await requireStudio((await params).studio);
  return <Panel cfg={cfg} studio={studio} email={user.email ?? ''} hasPassword={!!user.user_metadata?.has_password} initial={await loadPanel(sb, studio)} />;
}
