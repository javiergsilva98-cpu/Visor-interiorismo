import { VISOR_HTML } from '@/lib/visor-html.generated';

export type VisorConfig = {
  supabaseUrl: string;
  supabaseKey: string;
  studioSlug: string;
  projectSlug: string;
  projectId: string;
  studioId: string;
};

const MAIN_SCRIPT = '<script>\n{';

// Sirve el HTML del visor tal cual. Con config, inyecta antes del script principal el puente
// que define window.claude.use (db, assets, user, downloads) sobre Supabase.
export function visorResponse(config: VisorConfig | null, status = 200): Response {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  let inject = '';
  if (config) {
    const json = JSON.stringify(config).replace(/</g, '\\u003c');
    inject = `<script nonce="${nonce}">window.__VISOR__=${json}</script>\n<script nonce="${nonce}" src="/visor-bridge.js"></script>\n`;
  }
  const html = VISOR_HTML.replace(MAIN_SCRIPT, `${inject}<script nonce="${nonce}">\n{`);

  const supa = config ? new URL(config.supabaseUrl) : null;
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    `connect-src 'self' blob: data:${supa ? ` ${supa.origin} wss://${supa.host}` : ''}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    'frame-ancestors *', // el visor se puede incrustar en la web del estudio
  ].join('; ');

  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': csp,
      'Cache-Control': config ? 'private, no-store' : 'public, max-age=0, must-revalidate',
      // En el dominio propio del estudio la ruta es /<proyecto> y no la cubren las cabeceras de next.config.ts.
      ...(config ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
    },
  });
}
