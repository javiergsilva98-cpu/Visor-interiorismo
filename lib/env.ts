// Configuración pública de Supabase. La clave publicable/anon es pública por diseño: la seguridad la ponen las políticas RLS.
// Por eso hay valores por defecto (proyecto «Visor-interiorismo»); las variables de entorno los sustituyen si existen.
const DEFAULT_URL = 'https://kdfffvjlsnblbwwohkuq.supabase.co';
const DEFAULT_KEY = 'sb_publishable_jjYtQIOXPF96d-_yZfCFDg__1qJFgjR';

export function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_URL;
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim() || DEFAULT_KEY;
  if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return null;
  return { url, key };
}
