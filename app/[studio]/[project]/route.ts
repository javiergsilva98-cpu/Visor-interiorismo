import { visorResponse } from '@/lib/visor-response';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { SLUG_RE, RESERVED, validProjectSlug } from '@/lib/slugs';

export const dynamic = 'force-dynamic';

const page = (title: string, text: string, status: number) =>
  new Response(
    `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
    `<body style="font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;color:#1c1b19">` +
    `<h1 style="font-weight:600">${title}</h1><p>${text}</p><p><a href="/">Volver al inicio</a></p></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } },
  );

// /<estudio>/<proyecto>: el visor con los datos del proyecto en Supabase.
export async function GET(_req: Request, { params }: { params: Promise<{ studio: string; project: string }> }) {
  const { studio, project } = await params;
  const notFound = () => page('Proyecto no encontrado', 'El enlace no existe o el estudio aún no lo ha publicado.', 404);
  if (RESERVED.has(studio) || !SLUG_RE.test(studio) || !validProjectSlug(project)) return notFound();

  const cfg = supabaseConfig();
  const sb = await serverSupabase();
  if (!cfg || !sb) return page('Visor no configurado', 'Falta conectar la base de datos (variables de Supabase en Vercel).', 503);

  const { data, error } = await sb.rpc('get_project', { studio_slug: studio, project_slug: project });
  if (error) return page('Error temporal', 'No se pudo cargar el proyecto. Prueba de nuevo en unos minutos.', 503);
  const row = (data as { id: string; studio_id: string }[] | null)?.[0];
  if (!row) return notFound();

  return visorResponse({
    supabaseUrl: cfg.url, supabaseKey: cfg.key,
    studioSlug: studio, projectSlug: project, projectId: row.id, studioId: row.studio_id,
  });
}
