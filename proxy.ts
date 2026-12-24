import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { supabaseConfig } from '@/lib/env';
import { hostname, isMainHost, lookupDomain, routeForDomain } from '@/lib/domains';
import { simplePage } from '@/lib/simple-page';

// 1) Si la visita llega por el dominio propio de un estudio, enseña solo los proyectos de ese estudio.
// 2) Refresca la sesión de Supabase (cookies) antes de cada petición. Si no hay cookie de sesión, no hace nada.
export async function proxy(request: NextRequest) {
  const cfg = supabaseConfig();
  let rewriteTo: URL | null = null;

  const host = hostname(request.headers.get('host'));
  if (cfg && !isMainHost(host)) {
    const found = await lookupDomain(host, cfg);
    if (found.status === 'error') return simplePage('Error temporal', 'No se pudo cargar la página. Prueba de nuevo en unos minutos.', 503);
    if (found.status === 'unknown') return simplePage('Dominio sin activar', 'Esta dirección todavía no está conectada a ningún estudio.', 404);
    if (found.status === 'found') {
      const route = routeForDomain(request.nextUrl.pathname, found.studio.slug);
      if (route.kind === 'home') return simplePage(found.studio.name, 'Para ver tu proyecto, abre el enlace que te ha enviado el estudio.', 200);
      if (route.kind === 'notFound') return simplePage('Proyecto no encontrado', 'El enlace no existe o el estudio aún no lo ha publicado.', 404);
      if (route.kind === 'redirect') return NextResponse.redirect(new URL(route.to, `https://${host}`));
      if (route.kind === 'project') { rewriteTo = request.nextUrl.clone(); rewriteTo.pathname = route.path; }
    }
  }
  const next = () => (rewriteTo ? NextResponse.rewrite(rewriteTo, { request }) : NextResponse.next({ request }));

  if (!cfg || !request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) return next();

  let response = next();
  const sb = createServerClient(cfg.url, cfg.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = next();
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await sb.auth.getUser();
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|r/|fonts/|landing/|og-olivo\\.jpg|aviso-legal|privacidad|visor-bridge\\.js|favicon\\.ico|robots\\.txt).*)'],
};
