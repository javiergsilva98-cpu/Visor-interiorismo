// Dirección antigua de la demo: los enlaces ya compartidos siguen valiendo (el navegador conserva el #ancla).
export const dynamic = 'force-dynamic';
export function GET(req: Request) {
  return new Response(null, { status: 307, headers: { Location: `/demoestudio/demo1${new URL(req.url).search}` } });
}
