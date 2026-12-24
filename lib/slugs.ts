// Rutas que no pueden usarse como slug de estudio porque son páginas de la propia web.
export const RESERVED = new Set([
  'api', 'auth', 'proyectos', 'og.jpg', 'og-olivo.jpg', 'iniciar-sesion', 'cerrar-sesion', 'contrasena', 'demo', 'demoestudio', 'r', 'landing', 'fonts', 'panel', 'estudio', 'estudios',
  'aviso-legal', 'privacidad', 'cookies', 'terminos', 'precios', 'contacto', 'blog', 'ayuda', 'admin', 'app',
  'favicon.ico', 'robots.txt', 'sitemap.xml', 'visor-bridge.js', '_next', '_blob', 'www',
]);
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])$/;

export function slugify(s: string, max = 40): string {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, max).replace(/-$/, '');
}

// Tampoco sirven como nombre de proyecto: chocarían con el panel (/<estudio>/admin) o, en un dominio propio, con las rutas de la web.
export const validProjectSlug = (s: string) => SLUG_RE.test(s) && !RESERVED.has(s) && s !== 'ajustes';

// Slug de proyecto legible + sufijo aleatorio: el enlace del cliente no se puede adivinar.
export function projectSlug(title: string): string {
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  return `${slugify(title, 50) || 'proyecto'}-${rnd}`;
}
