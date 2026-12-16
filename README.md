# Visor de interiorismo

Next.js + Supabase, desplegado en Vercel (auto-deploy desde `main`).

## Rutas

| Ruta | Qué es |
| --- | --- |
| `/` | Landing (si existe `public/landing/index.html`); si no, la demo |
| `/demo` | Visor de ejemplo sin base de datos (favoritos y notas en el navegador) |
| `/iniciar-sesion` | Acceso del estudio por enlace mágico (sin contraseñas) |
| `/<estudio>` | Panel privado del estudio: crear, publicar y compartir proyectos |
| `/<estudio>/<proyecto>` | Visor con datos reales: editor para el estudio, «Enviar al estudio» para clientes |

## Cómo funciona

- El visor sigue siendo un único HTML (`visor/index.html`), sin cambios. Se escribió para los artefactos de Claude, que exponen `window.claude.use('db'|'assets'|'user'|'downloads')`.
- `bridge/bridge.ts` implementa esa misma interfaz sobre Supabase y se inyecta antes del script del visor (`lib/visor-response.ts`), con CSP con nonce.
- Los clientes no tienen cuenta: al enviar su selección se crea una sesión anónima de Supabase.
- Renders subidos: bucket privado `renders`, servidos desde el mismo dominio por `/_blob/<id>` → `app/api/blob`, con el permiso que decide la política de Storage.
- Esquema y políticas RLS: `supabase/schema.sql` (modelo ya preparado para varios estudios).

## Desarrollo

```bash
cp .env.example .env.local   # rellena URL y clave publicable de Supabase
npm install
npm run dev
```

`npm run build` genera antes el puente (`public/visor-bridge.js`) y el HTML incrustado (`lib/visor-html.generated.ts`), ambos fuera de git.

## Seguridad

- Solo la clave publicable va al navegador. La clave `service_role`/secret **no** se usa en esta app.
- Toda la protección está en RLS: los proyectos solo se leen por `get_project()` (publicado o miembro del estudio), nadie puede listar proyectos ajenos y los enlaces de proyecto llevan un sufijo aleatorio.
- Solo los correos de `studio_invites` pueden crear un estudio.
