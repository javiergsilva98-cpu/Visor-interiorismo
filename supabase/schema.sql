-- Visor de interiorismo · esquema de base de datos (paso 2, preparado para multi-estudio)
-- Ejecutar UNA vez en Supabase → SQL Editor → New query → pegar → Run.
-- Es idempotente en lo posible: se puede volver a ejecutar sin romper datos.

-- ============ Tablas ============

create table if not exists public.studios (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  name        text not null check (char_length(name) between 1 and 120),
  created_at  timestamptz not null default now()
);

create table if not exists public.studio_members (
  studio_id   uuid not null references public.studios(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'editor' check (role in ('owner','editor')),
  created_at  timestamptz not null default now(),
  primary key (studio_id, user_id)
);
create index if not exists studio_members_user_idx on public.studio_members(user_id);

-- Correos autorizados a crear un estudio (alta por invitación, evita que cualquiera abra estudios).
create table if not exists public.studio_invites (
  email       text primary key check (email = lower(email)),
  created_at  timestamptz not null default now()
);

create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  studio_id   uuid not null references public.studios(id) on delete cascade,
  slug        text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])$'),
  title       text not null check (char_length(title) between 1 and 160),
  data        jsonb check (data is null or pg_column_size(data) < 1048576),
  published   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null,
  unique (studio_id, slug)
);

-- Una selección por cliente y proyecto (el cliente es un usuario anónimo de Supabase Auth).
create table if not exists public.selections (
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  data        jsonb not null check (pg_column_size(data) < 65536),
  total       numeric(12,2),
  updated_at  timestamptz not null default now(),
  primary key (project_id, user_id)
);

-- ============ Funciones auxiliares (security definer, sin recursión en RLS) ============

create or replace function public.is_studio_member(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studio_members m where m.studio_id = sid and m.user_id = auth.uid());
$$;

create or replace function public.is_project_member(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p join public.studio_members m on m.studio_id = p.studio_id
    where p.id = pid and m.user_id = auth.uid());
$$;

create or replace function public.is_project_published(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.published from public.projects p where p.id = pid), false);
$$;

-- Lectura de un proyecto por URL /<estudio>/<proyecto>. Devuelve fila solo si está publicado
-- o si quien pregunta es del estudio. No permite listar proyectos ajenos.
create or replace function public.get_project(studio_slug text, project_slug text)
returns table (id uuid, studio_id uuid, studio_name text, title text, data jsonb, published boolean, can_edit boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.studio_id, s.name, p.title, p.data, p.published,
         exists (select 1 from public.studio_members m where m.studio_id = s.id and m.user_id = auth.uid())
           and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
  from public.projects p join public.studios s on s.id = p.studio_id
  where s.slug = studio_slug and p.slug = project_slug
    and (p.published or exists (select 1 from public.studio_members m where m.studio_id = s.id and m.user_id = auth.uid()));
$$;

-- Alta del estudio: solo correos invitados y no anónimos. Quien lo crea queda como owner.
create or replace function public.create_my_studio(studio_name text, studio_slug text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare sid uuid; mail text := lower(auth.jwt() ->> 'email');
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Necesitas iniciar sesión';
  end if;
  if not exists (select 1 from public.studio_invites i where i.email = mail) then
    raise exception 'Este correo no tiene invitación para crear un estudio';
  end if;
  insert into public.studios(name, slug) values (studio_name, studio_slug) returning id into sid;
  insert into public.studio_members(studio_id, user_id, role) values (sid, auth.uid(), 'owner');
  delete from public.studio_invites where email = mail;
  return sid;
end $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); if tg_table_name = 'projects' then new.updated_by = auth.uid(); end if; return new; end $$;

drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();
drop trigger if exists selections_touch on public.selections;
create trigger selections_touch before update on public.selections for each row execute function public.touch_updated_at();

-- ============ Row Level Security ============

alter table public.studios        enable row level security;
alter table public.studio_members enable row level security;
alter table public.studio_invites enable row level security; -- sin políticas: solo se gestiona desde el SQL Editor
alter table public.projects       enable row level security;
alter table public.selections     enable row level security;

drop policy if exists studios_select on public.studios;
create policy studios_select on public.studios for select to authenticated using (public.is_studio_member(id));
drop policy if exists studios_update on public.studios;
create policy studios_update on public.studios for update to authenticated
  using (exists (select 1 from public.studio_members m where m.studio_id = id and m.user_id = auth.uid() and m.role = 'owner'));

drop policy if exists members_select on public.studio_members;
create policy members_select on public.studio_members for select to authenticated using (public.is_studio_member(studio_id));

drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects for select to authenticated using (public.is_studio_member(studio_id));
drop policy if exists projects_insert on public.projects;
create policy projects_insert on public.projects for insert to authenticated
  with check (public.is_studio_member(studio_id) and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update to authenticated
  using (public.is_studio_member(studio_id)) with check (public.is_studio_member(studio_id));
drop policy if exists projects_delete on public.projects;
create policy projects_delete on public.projects for delete to authenticated using (public.is_studio_member(studio_id));

drop policy if exists selections_select on public.selections;
create policy selections_select on public.selections for select to authenticated
  using (user_id = auth.uid() or public.is_project_member(project_id));
drop policy if exists selections_insert on public.selections;
create policy selections_insert on public.selections for insert to authenticated
  with check (user_id = auth.uid() and (public.is_project_published(project_id) or public.is_project_member(project_id)));
drop policy if exists selections_update on public.selections;
create policy selections_update on public.selections for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (public.is_project_published(project_id) or public.is_project_member(project_id)));
drop policy if exists selections_delete on public.selections;
create policy selections_delete on public.selections for delete to authenticated
  using (user_id = auth.uid() or public.is_project_member(project_id));

-- Permisos explícitos: Supabase no siempre los da por defecto en las tablas nuevas, y sin ellos RLS ni se llega a evaluar.
-- Nadie sin sesión toca las tablas directamente (la lectura pública va por get_project).
revoke all on public.studios, public.studio_members, public.studio_invites, public.projects, public.selections from anon, authenticated;
grant select on public.studios, public.studio_members to authenticated;
grant select, insert, update, delete on public.projects, public.selections to authenticated;
revoke all on function public.create_my_studio(text, text) from anon, public;
grant execute on function public.create_my_studio(text, text) to authenticated;
grant execute on function public.get_project(text, text) to anon, authenticated;

-- ============ Storage: renders privados ============
-- Ruta de cada archivo: <studio_id>/<project_id>/<uuid>.<ext>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('renders', 'renders', false, 15728640, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_asset(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    where p.id::text = split_part(object_name, '/', 2)
      and p.studio_id::text = split_part(object_name, '/', 1)
      and (p.published or exists (select 1 from public.studio_members m where m.studio_id = p.studio_id and m.user_id = auth.uid())));
$$;

create or replace function public.can_write_asset(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false and exists (
    select 1 from public.projects p join public.studio_members m on m.studio_id = p.studio_id
    where p.id::text = split_part(object_name, '/', 2)
      and p.studio_id::text = split_part(object_name, '/', 1)
      and m.user_id = auth.uid());
$$;

drop policy if exists renders_read on storage.objects;
create policy renders_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'renders' and public.can_read_asset(name));
drop policy if exists renders_insert on storage.objects;
create policy renders_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'renders' and public.can_write_asset(name));
drop policy if exists renders_delete on storage.objects;
create policy renders_delete on storage.objects for delete to authenticated
  using (bucket_id = 'renders' and public.can_write_asset(name));
