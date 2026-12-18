import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { supabaseConfig } from '@/lib/env';

// Refresca la sesión de Supabase (cookies) antes de cada petición. Si no hay cookie de sesión, no hace nada.
export async function proxy(request: NextRequest) {
  const cfg = supabaseConfig();
  if (!cfg || !request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) return NextResponse.next();

  let response = NextResponse.next({ request });
  const sb = createServerClient(cfg.url, cfg.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await sb.auth.getUser();
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|r/|fonts/|landing/|og(-olivo)?\\.jpg|aviso-legal|privacidad|visor-bridge\\.js|favicon\\.ico|robots\\.txt).*)'],
};
