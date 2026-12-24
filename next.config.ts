import type { NextConfig } from 'next';
import { existsSync } from 'node:fs';
import path from 'node:path';

const hasLanding = existsSync(path.join(process.cwd(), 'public/landing/index.html'));

const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: security },
      // Las páginas de la web (login, panel) no se pueden incrustar; el visor sí (lo controla su propia CSP).
      { source: '/iniciar-sesion', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
      { source: '/:studio((?!demo$)[a-z0-9-]+)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
      { source: '/:studio/admin/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
      { source: '/:studio/:project/entrar', headers: [{ key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/r/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }, { key: 'X-Robots-Tag', value: 'noindex' }] },
      { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Fase de pruebas: ni el proyecto de ejemplo ni los de los estudios se indexan.
      { source: '/proyectos/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/:studio/:project', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        ...(hasLanding ? [{ source: '/', destination: '/landing/index.html' }] : []),
        // El visor usa rutas relativas "r/..." para los renders de ejemplo: en /<estudio>/<proyecto> apuntan a /<estudio>/r/...
        { source: '/:studio/r/:file*', destination: '/r/:file*' },
        // Imágenes subidas por el estudio: el visor las pide a /_blob/<id>
        { source: '/_blob/:path*', destination: '/api/blob/:path*' },
        { source: '/aviso-legal', destination: '/aviso-legal.html' },
        { source: '/privacidad', destination: '/privacidad.html' },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default config;
