# Visor de interiorismo

Prototipo estático del visor interactivo. La home `/` es la landing de ejemplo en `public/landing/` (rewrite en `vercel.json`).

- `/proyectos/demo` (`proyectos/demo.html`): visor con los renders de un proyecto real (`r/`). No enlazado desde la landing y con `noindex, nofollow`.
- `/demo`: demo oficial con la «Vivienda Olivo», una vivienda ficticia con imágenes generadas con IA (en `r/olivo/`). Es el mismo visor (`proyectos/demo.html`, rewrite en `vercel.json`), que carga `olivoProject()` cuando la ruta es `/demo`. Las zonas se detectaron comparando cada variante con su imagen base. Las selecciones se guardan aparte (`iv-sel-olivo`).
- Zonas con varias áreas (`z.more`) y zonas de «Estilo completo» (`z.full`), que cubren toda la imagen y se desactivan al elegir un elemento suelto.

Se despliega en Vercel sin build: cada push a `main` publica una versión nueva.

Sin base de datos todavía: favoritos, notas y selección se guardan en el navegador (localStorage).
El guardado del editor y «Enviar al estudio» llegarán con Supabase en el paso 2.

## Versión pública (sin Claude)

- El cliente envía su selección por **WhatsApp** o **email**, con el resumen ya escrito. El número y el email del estudio se configuran en Editar → Proyecto (`P.contact`). Si están vacíos, el cliente elige a quién enviarla.
- **Descargar lámina** y **Exportar proyecto** usan la descarga normal del navegador.
- Renders: el visor sirve `r/x.webp` y, en pantallas pequeñas o con ahorro de datos, `r/m/x.webp`. Los `.jpg` siguen siendo el original. Para regenerar los WebP: calidad 82 a tamaño completo, y 1400 px de ancho (3072 en 360°) para móvil.
- Fuentes autoalojadas en `fonts/` (OFL), sin Google Fonts.
- Textos legales: `aviso-legal.html` y `privacidad.html`, en modo «versión de prueba no comercial». Antes de vender hay que añadir los datos del titular. El sitio lleva `noindex` mientras dure la fase de pruebas.
- Vista previa al compartir: `og-olivo.jpg` (Vivienda Olivo; la landing usa `public/landing/img/og-olivo.jpg`) y etiquetas Open Graph. La URL de la imagen es absoluta (`visor-interiorismo.vercel.app`): hay que cambiarla si se pone dominio propio.

## Luz

- Botón **Luz** (tecla L): control de temperatura de luz fría ↔ cálida. Es un filtro de color sobre la imagen (capa con `mix-blend-mode: soft-light`), no gasta renders. No se aplica a la lámina descargada.
- **Momentos del día** por vista (`v.moments = [{id, name, src}]`): renders con la misma cámara y otra luz (mañana, atardecer, noche). Se añaden en Editar → Escena → Momentos del día. Con un momento activo no se componen las variantes de muebles; al elegir una opción se vuelve a «Día».

## Aprobar selección

- En el paso 3 (Presupuesto) el cliente pulsa **Aprobar selección**: se guarda una copia cerrada con versión, fecha, nombre, productos y precios de ese momento. Una versión aprobada no se edita; si cambia algo, aprueba otra.
- **Bandeja del estudio**: diferencias con la propuesta o con la versión anterior, imágenes, desglose y respuesta (confirmar o pedir cambios). El cliente ve la respuesta en el paso 3. En la demo se abre con el botón o en `/demo#estudio`.
- Sin base de datos las aprobaciones viven solo en el navegador (`localStorage`, clave `<LSK>-ap`). En `/proyectos/demo` el cliente las manda por WhatsApp o email.
