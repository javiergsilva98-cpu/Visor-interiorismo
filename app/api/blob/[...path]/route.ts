import { serverSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|avif)$/;
const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif' };

// Sirve los renders del bucket privado desde el mismo dominio (el visor los procesa en canvas y necesita mismo origen).
// El permiso lo decide la política de Storage: proyecto publicado o miembro del estudio.
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  const m = RE.exec(path);
  if (!m) return new Response('Not found', { status: 404 });
  const sb = await serverSupabase();
  if (!sb) return new Response('Not configured', { status: 503 });
  const { data, error } = await sb.storage.from('renders').download(path);
  if (error || !data) return new Response('Not found', { status: 404 });
  return new Response(data.stream(), {
    headers: {
      'Content-Type': TYPES[m[1]],
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
}
