import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseConfig } from '@/lib/env';

// Cliente de servidor con la sesión del usuario (cookies). Respeta RLS: nunca usa la clave service_role.
export async function serverSupabase() {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  const store = await cookies();
  return createServerClient(cfg.url, cfg.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { for (const { name, value, options } of list) store.set(name, value, options); } catch { /* en Server Components no se pueden escribir cookies; lo hace proxy.ts */ }
      },
    },
  });
}
