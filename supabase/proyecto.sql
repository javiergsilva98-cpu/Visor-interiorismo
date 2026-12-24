-- Página completa del proyecto (/<estudio>/admin/proyecto/<id>). Ejecutar después de panel.sql. Se puede repetir sin romper datos.

-- Notas del estudio. En columna propia y no en data, porque data es lo que recibe el cliente con el enlace:
-- get_project() no devuelve esta columna y la tabla solo la leen los miembros del estudio (RLS).
alter table public.projects add column if not exists internal_notes text;
alter table public.projects drop constraint if exists projects_internal_notes_len;
alter table public.projects add constraint projects_internal_notes_len check (char_length(internal_notes) <= 10000);

-- Ahora un proyecto tiene datos desde que se crea, aunque aún no tenga renders: para publicar hace falta al menos una vista.
alter table public.projects drop constraint if exists projects_published_ready;
alter table public.projects add constraint projects_published_ready
  check (not published or (archived_at is null and coalesce(jsonb_path_exists(data, '$.views[0]'), false)));
