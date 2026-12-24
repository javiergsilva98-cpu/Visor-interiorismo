# Visor de interiorismo

Next.js + Supabase, desplegado en Vercel (auto-deploy desde `main`).

## Rutas

| Ruta | Qué es |
| --- | --- |
| `/` | Landing de ejemplo (`public/landing/`) |
| `/demoestudio/demo1` | Demo oficial «Vivienda Olivo» (vivienda ficticia, imágenes generadas con IA en `public/r/olivo/`). Mismo visor, que carga `olivoProject()` en esa ruta. `/demo` redirige aquí |
| `/demoestudio/admin` | Demo del panel del estudio, con datos ficticios. Las aprobaciones hechas en `/demoestudio/demo1` aparecen aquí (mismo navegador) |
| `/proyectos/demo` | Visor con los renders del proyecto real, sin base de datos (envío por WhatsApp o email), `noindex` |
| `/iniciar-sesion` | Entrada con correo y contraseña. A un cliente invitado le lista sus proyectos |
| `/contrasena` | Crear o cambiar la contraseña (se llega desde el enlace del correo o desde el panel) |
| `/<estudio>/<proyecto>/entrar` | Entrada de los clientes invitados a un proyecto |
| `/<estudio>/admin` | Panel privado del estudio: proyectos (crear con renders, publicar, archivar, borrar) y respuestas de los clientes. `/<estudio>` redirige aquí |
| `/<estudio>/<proyecto>` | Visor con datos reales: editor para el estudio, «Enviar al estudio» para clientes |

## Cómo funciona

- El visor sigue siendo un único HTML (`visor/index.html`), sin cambios. Se escribió para los artefactos de Claude, que exponen `window.claude.use('db'|'assets'|'user'|'downloads')`.
- `bridge/bridge.ts` implementa esa misma interfaz sobre Supabase y se inyecta antes del script del visor (`lib/visor-response.ts`), con CSP con nonce.
- En un proyecto abierto con enlace el cliente no tiene cuenta: al enviar su selección se crea una sesión anónima de Supabase. En uno solo para invitados entra con su correo.
- Renders subidos: bucket privado `renders`, servidos desde el mismo dominio por `/_blob/<id>` → `app/api/blob`, con el permiso que decide la política de Storage.
- Esquema y políticas RLS: `supabase/schema.sql` (modelo ya preparado para varios estudios).

## Versión sin base de datos (/proyectos/demo)

- El cliente envía su selección por WhatsApp o email (contacto en Editar → Proyecto, `P.contact`). Descargar lámina y exportar usan la descarga normal del navegador.
- Renders: el visor sirve `r/x.webp` y, en pantallas pequeñas o con ahorro de datos, `r/m/x.webp`. Los `.jpg` son el original (`public/r/`).
- Fuentes autoalojadas en `public/fonts/` (OFL). Legales en `public/aviso-legal.html` y `public/privacidad.html` (versión de prueba no comercial). `og-olivo.jpg` usa URL absoluta de vercel.app.

## Zonas

- Zonas con varias áreas (`z.more`) y zonas de «Estilo completo» (`z.full`), que cubren toda la imagen y se desactivan al elegir un elemento suelto.

## Luz

- Botón **Luz** (tecla L): control de temperatura de luz fría ↔ cálida. Es un filtro de color sobre la imagen (capa con `mix-blend-mode: soft-light`), no gasta renders. No se aplica a la lámina descargada.
- **Momentos del día** por vista (`v.moments = [{id, name, src}]`): renders con la misma cámara y otra luz (mañana, atardecer, noche). Se añaden en Editar → Escena → Momentos del día. Con un momento activo no se componen las variantes de muebles; al elegir una opción se vuelve a «Día».

## Aprobar selección

- En el paso 3 (Presupuesto) el cliente pulsa **Aprobar selección**: se guarda una copia cerrada con versión, fecha, nombre, productos y precios de ese momento. Una versión aprobada no se edita; si cambia algo, aprueba otra.
- **Bandeja del estudio**: diferencias con la propuesta o con la versión anterior, imágenes, desglose y respuesta (confirmar o pedir cambios). El cliente ve la respuesta en el paso 3. En la demo se abre con el botón o en `/demoestudio/demo1#estudio`.
- Sin base de datos las aprobaciones viven solo en el navegador (`localStorage`, clave `<LSK>-ap`). En `/proyectos/demo` el cliente las manda por WhatsApp o email.
- Con base de datos: tabla `approvals` (`supabase/approvals.sql`). El servidor pone versión, fecha y estado; el cliente no puede editar ni borrar lo aprobado y el estudio solo escribe `status` y `reply`. El panel `/<estudio>/admin` avisa de las pendientes y enlaza a `/<estudio>/<proyecto>#aprobaciones`.

## Panel del estudio

- `components/panel/`: la misma interfaz con dos orígenes de datos, `store-supabase.ts` y `store-demo.ts`. Las lecturas están en `lib/panel.ts`.
- `supabase/panel.sql`: cliente y archivado del proyecto, título igual en panel y visor, y qué envíos ha visto el estudio (`selection_reviews`). Hay que ejecutarlo **antes** de desplegar el panel.
- `supabase/proyecto.sql`: notas internas del proyecto y condición para publicar (al menos una vista). Siempre **después** de `panel.sql`, que vuelve a crear esa condición.
- `/<estudio>/admin/proyecto/<id>` (`components/project/`): página completa del proyecto. Escribe el mismo JSON que lee el visor (`lib/project.ts`) y detecta en el navegador qué cambia entre el render base y cada variante (`lib/detect-change.ts`).
- Archivar despublica: el enlace del cliente deja de funcionar. Sin renders no se puede publicar.
- `admin` y `ajustes` están reservados y no sirven como dirección de proyecto.

## Acceso de clientes y contraseñas

- `projects.access`: `link` (cualquiera con el enlace, por defecto) o `invite` (solo los correos de `project_clients`). La regla es `can_view_project()` y la usan la lectura, los renders, las selecciones y las aprobaciones.
- El estudio decide qué puede tocar el cliente en Editar → Vista → zona: `o.off` oculta una opción (y las propuestas que la usan) y `z.lock` deja la zona fija a lo que traiga la propuesta. `client_view()` quita lo oculto antes de enviarlo y `check_client_choice()` rechaza selecciones con algo no disponible.
- El servidor no recalcula el importe de lo aprobado: es el que calculó el navegador del cliente.
- Contraseñas: las guarda Supabase Auth, nunca esta app. El enlace por correo solo se usa la primera vez o si se olvida.
- El correo incluido en Supabase solo envía a miembros del equipo. Para escribir a clientes hay que configurar un SMTP propio en Authentication → Emails. En las plantillas «Magic link» y «Confirm signup» conviene añadir `{{ .Token }}`: el código sirve aunque el correo se abra en otro dispositivo.
- «Confirm email» tiene que seguir activado: sin él, cualquiera podría registrarse con el correo de un invitado.
- Actualizar una base de datos existente: volver a ejecutar `schema.sql`, `approvals.sql`, `panel.sql` y `proyecto.sql`, en ese orden y **antes** de desplegar.

## Proyecto de ejemplo

`supabase/ejemplo/` guarda la Vivienda Olivo y respuestas de clientes ficticias, generadas con el propio visor. `cargar.sql` las mete en un estudio. Los renders son los de `public/r/olivo/`. Los usuarios anónimos de ejemplo llevan `raw_user_meta_data.ejemplo = true`.

## Desarrollo

```bash
cp .env.example .env.local   # opcional: solo para usar otro proyecto de Supabase
npm install
npm run dev
```

Sin variables se usa el proyecto de Supabase por defecto de `lib/env.ts` (URL y clave publicable, públicas por diseño). Base de datos nueva: ejecutar `supabase/schema.sql` y después `supabase/approvals.sql`, `supabase/panel.sql` y `supabase/proyecto.sql`.

`npm run build` genera antes el puente (`public/visor-bridge.js`) y el HTML incrustado (`lib/visor-html.generated.ts`), ambos fuera de git.

## Seguridad

- Solo la clave publicable va al navegador. La clave `service_role`/secret **no** se usa en esta app.
- Toda la protección está en RLS: los proyectos solo se leen por `get_project()` (quien puede verlo según `can_view_project()`), nadie puede listar proyectos ajenos y los enlaces de proyecto llevan un sufijo aleatorio.
- Solo los correos de `studio_invites` pueden crear un estudio.
