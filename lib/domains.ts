// Dominio propio por estudio: proyectos.estudio.com/<proyecto> muestra lo mismo que /<estudio>/<proyecto>.
import { RESERVED, SLUG_RE } from '@/lib/slugs';

// Dominio principal de la web. Si algún día se compra uno, hay que poner SITE_HOST en Vercel.
export const SITE_HOST = process.env.SITE_HOST?.trim().toLowerCase() || 'visor-interiorismo.vercel.app';
// Destino del CNAME que Vercel enseña en Settings → Domains (es propio de cada proyecto de Vercel).
export const CNAME_TARGET = process.env.CNAME_TARGET?.trim() || '';

// Igual que el check de supabase/domains.sql: subdominio (al menos tres partes), en minúsculas.
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z]([a-z0-9-]{0,61}[a-z0-9])$/;

// Acepta lo que la gente pega («https://Proyectos.Estudio.com/») y devuelve el dominio limpio, o null si no vale.
export function normalizeDomain(input: string): string | null {
  const d = input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
  return d.length <= 253 && DOMAIN_RE.test(d) && !isMainHost(d) ? d : null;
}

export function hostname(hostHeader: string | null): string {
  return (hostHeader ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
}

// Hosts de la propia web: producción, previews de Vercel y desarrollo.
export function isMainHost(host: string): boolean {
  return !host || host === SITE_HOST || host === `www.${SITE_HOST}` || host.endsWith('.vercel.app')
    || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

// Enlace que se comparte con el cliente. domain: el dominio ACTIVO del estudio, o null.
export function publicProjectUrl(origin: string, studioSlug: string, projectSlug: string, domain?: string | null): string {
  return domain ? `https://${domain}/${projectSlug}` : `${origin}/${studioSlug}/${projectSlug}`;
}

export type DomainRoute =
  | { kind: 'home' } | { kind: 'pass' } | { kind: 'notFound' }
  | { kind: 'project'; path: string }   // se sirve sin cambiar la URL
  | { kind: 'redirect'; to: string };

// Qué se enseña en el dominio de un estudio: sus proyectos y nada más. Panel y acceso siguen en la web principal.
export function routeForDomain(pathname: string, studioSlug: string): DomainRoute {
  if (pathname === '/') return { kind: 'home' };
  if (/^\/(_next|_blob|api\/blob)\//.test(pathname)) return { kind: 'pass' };
  const parts = pathname.split('/').filter(Boolean);
  if (pathname === '/iniciar-sesion') return { kind: 'redirect', to: `https://${SITE_HOST}/iniciar-sesion` };
  // Zona del estudio (/admin..., con o sin /<estudio> delante): se abre en la web principal, donde está su sesión.
  const own = parts[0] === studioSlug ? parts.slice(1) : parts;
  if (own.length === 0 || own[0] === 'admin') {
    return { kind: 'redirect', to: `https://${SITE_HOST}/${[studioSlug, ...own].join('/')}` };
  }
  const slug = parts.length === 1 ? parts[0] : parts.length === 2 && parts[0] === studioSlug ? parts[1] : '';
  if (!SLUG_RE.test(slug) || RESERVED.has(slug)) return { kind: 'notFound' };
  return parts.length === 1 ? { kind: 'project', path: `/${studioSlug}/${slug}` } : { kind: 'redirect', to: `/${slug}` };
}

export type DomainStudio = { slug: string; name: string };
export type DomainLookup = { status: 'found'; studio: DomainStudio } | { status: 'unknown' } | { status: 'off' } | { status: 'error' };

const TTL = 60_000;
const cache = new Map<string, { value: DomainLookup; until: number }>();

// Busca el dominio en Supabase, con un minuto de memoria para no preguntar en cada imagen.
// «off»: la función SQL no existe todavía (supabase/domains.sql sin ejecutar).
export async function lookupDomain(host: string, cfg: { url: string; key: string }): Promise<DomainLookup> {
  const hit = cache.get(host);
  if (hit && hit.until > Date.now()) return hit.value;
  let value: DomainLookup;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/rpc/studio_by_domain`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(5000),
      headers: { apikey: cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ host }),
    });
    const body = await res.json();
    if (res.ok) value = body[0] ? { status: 'found', studio: body[0] } : { status: 'unknown' };
    else value = { status: body?.code === 'PGRST202' ? 'off' : 'error' };
  } catch { value = { status: 'error' }; }
  if (value.status === 'error') return hit?.value ?? value; // si la base de datos falla, vale la última respuesta buena
  if (cache.size > 500) cache.clear();
  cache.set(host, { value, until: Date.now() + TTL });
  return value;
}
