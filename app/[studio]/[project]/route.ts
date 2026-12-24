import { after } from 'next/server';
import { visorResponse } from '@/lib/visor-response';
import { serverSupabase } from '@/lib/supabase/server';
import { supabaseConfig } from '@/lib/env';
import { SLUG_RE, RESERVED, validProjectSlug } from '@/lib/slugs';

export const dynamic = 'force-dynamic';

const page = (title: string, text: string, status: number) =>
  new Response(
    `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
    `<link rel="stylesheet" href="/fonts/fonts.css"><body style="font:16px/1.6 Manrope,system-ui,sans-serif;max-width:32rem;margin:18vh auto;padding:0 1.5rem;color:#1c1b19;background:#fff">` +
    `<h1 style="font:400 2.6rem/1.12 Newsreader,Georgia,serif;margin:0 0 1rem">${title}</h1><p>${text}</p><p><a href="/" style="color:inherit">Volver al inicio</a></p></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'" } },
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
  const row = (data as { id: string; studio_id: string; can_edit: boolean }[] | null)?.[0];
  if (!row) {
    const gate = await sb.rpc('project_gate', { studio_slug: studio, project_slug: project });
    if (gate.error) return page('Error temporal', 'No se pudo cargar el proyecto. Prueba de nuevo en unos minutos.', 503);
    if (!gate.data) return notFound();
    return new Response(null, { status: 307, headers: { Location: `/${studio}/${project}/entrar`, 'Cache-Control': 'no-store' } });
  }
  // El estudio ve en su panel si el invitado ha entrado. Si quien mira no está invitado, no cambia nada.
  if (!row.can_edit) after(async () => { await sb.rpc('mark_client_visit', { pid: row.id }); });

  return visorResponse({
    supabaseUrl: cfg.url, supabaseKey: cfg.key,
    studioSlug: studio, projectSlug: project, projectId: row.id, studioId: row.studio_id,
  });
}
