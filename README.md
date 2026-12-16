# Visor de interiorismo

Prototipo estático del visor interactivo (`demo.html`, servido en `/demo`, y los renders en `r/`). La home `/` es la landing de ejemplo en `public/landing/` (rewrite en `vercel.json`).
Se despliega en Vercel sin build: cada push a `main` publica una versión nueva.

Sin base de datos todavía: favoritos, notas y selección se guardan en el navegador (localStorage).
El guardado del editor y «Enviar al estudio» llegarán con Supabase en el paso 2.
