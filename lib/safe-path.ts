/** Ruta interna a la que volver tras entrar. Cualquier cosa que pueda llevar a otra web se descarta. */
export function safePath(next: string | null | undefined, fallback = '/iniciar-sesion'): string {
  if (!next?.startsWith('/')) return fallback;
  try {
    const u = new URL(next, 'http://interno');
    if (u.origin !== 'http://interno' || u.pathname.startsWith('//')) return fallback;
    return u.pathname + u.search + u.hash;
  } catch { return fallback; }
}
/** Dónde se entra para llegar a `next`: los proyectos tienen su propia página de acceso. */
export const signInPath = (next: string) => {
  const m = /^\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(next);
  return m && m[2] !== 'admin' ? `${next}/entrar` : '/iniciar-sesion';
};
