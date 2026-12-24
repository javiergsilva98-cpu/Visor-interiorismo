import Panel from '@/components/panel/panel';

export const metadata = { title: 'Demo del panel del estudio · Visor de interiorismo' };

export default function Page() { return <Panel cfg={null} studio={{ id: 'demo', slug: 'demoestudio', name: 'Demo Estudio' }} email="" initial={null} />; }
