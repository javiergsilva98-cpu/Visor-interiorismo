// Prepara el visor para Next.js:
// 1) empaqueta bridge/bridge.ts (adaptador window.claude.use → Supabase) en public/visor-bridge.js
// 2) incrusta visor/index.html como cadena en lib/visor-html.generated.ts (sin depender del sistema de archivos en Vercel)
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  entryPoints: [path.join(root, 'bridge/bridge.ts')],
  outfile: path.join(root, 'public/visor-bridge.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'none',
  logLevel: 'warning',
});

const html = await readFile(path.join(root, 'visor/index.html'), 'utf8');
if (!html.includes('<script>\n{')) throw new Error('visor/index.html: no encuentro el <script> principal donde inyectar el puente');
await writeFile(
  path.join(root, 'lib/visor-html.generated.ts'),
  `// Generado por scripts/build-visor.mjs. No editar.\nexport const VISOR_HTML = ${JSON.stringify(html)};\n`,
);
console.log('visor: puente y HTML preparados');
