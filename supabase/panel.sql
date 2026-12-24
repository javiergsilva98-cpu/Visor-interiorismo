-- Panel de gestión del estudio (/<estudio>/admin). Ejecutar después de schema.sql y approvals.sql. Se puede repetir sin romper datos.

-- Datos internos del proyecto: solo los lee el estudio (get_project() no los devuelve al cliente).
alter table public.projects add column if not exists client_name text;
alter table public.projects add column if not exists archived_at timestamptz;

alter table public.projects drop constraint if exists projects_client_name_len;
alter table public.projects add constraint projects_client_name_len check (char_length(client_name) between 1 and 120);
-- /<estudio>/admin es el panel: ningún proyecto puede ocupar esa dirección.
alter table public.projects drop constraint if exists projects_slug_reserved;
alter table public.projects add constraint projects_slug_reserved check (slug not in ('admin', 'ajustes'));
-- Un proyecto sin renders enseñaría el ejemplo del visor, y uno archivado no debe verse con el enlace.
alter table public.projects drop constraint if exists projects_published_ready;
alter table public.projects add constraint projects_published_ready check (not published or (data is not null and archived_at is null));

-- El título vive en la columna (panel) y dentro de data (visor): se cambie donde se cambie, quedan iguales.
create or replace function public.projects_sync_title()
returns trigger language plpgsql set search_path = '' as $$
declare t text;
begin
  if jsonb_typeof(new.data) is distinct from 'object' then return new; end if;
  if new.title is distinct from old.title then
    new.data := jsonb_set(new.data, '{title}', to_jsonb(new.title));
  elsif new.data ->> 'title' is distinct from old.data ->> 'title' then
    t := left(btrim(coalesce(new.data ->> 'title', '')), 160);
    if t <> '' then new.title := t; end if;
  end if;
  return new;
end $$;
revoke all on function public.projects_sync_title() from public, anon, authenticated;
drop trigger if exists projects_sync_title on public.projects;
create trigger projects_sync_title before update on public.projects for each row execute function public.projects_sync_title();

-- Qué selecciones enviadas (sin aprobar) ha visto ya el estudio. Va aparte para no tocar la fila del cliente ni su fecha.
create table if not exists public.selection_reviews (
  project_id  uuid not null,
  user_id     uuid not null,
  seen_at     timestamptz not null default now(),
  primary key (project_id, user_id),
  foreign key (project_id, user_id) references public.selections(project_id, user_id) on delete cascade
);
alter table public.selection_reviews enable row level security;
drop policy if exists selection_reviews_member on public.selection_reviews;
create policy selection_reviews_member on public.selection_reviews for all to authenticated
  using (public.is_project_member(project_id)) with check (public.is_project_member(project_id));
revoke all on public.selection_reviews from anon, authenticated;
grant select, insert, update, delete on public.selection_reviews to authenticated;
