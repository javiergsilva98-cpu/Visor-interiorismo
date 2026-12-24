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

-- Quién puede abrir un proyecto publicado: 'link' = cualquiera con el enlace; 'invite' = solo los correos de project_clients.
alter table public.projects add column if not exists access text not null default 'link';
alter table public.projects drop constraint if exists projects_access_check;
alter table public.projects add constraint projects_access_check check (access in ('link', 'invite'));

-- Clientes con acceso a un proyecto. El correo lo demuestra Supabase Auth; aquí no se guarda ninguna contraseña.
create table if not exists public.project_clients (
  project_id   uuid not null references public.projects(id) on delete cascade,
  email        text not null check (email = lower(btrim(email)) and char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  created_at   timestamptz not null default now(),
  user_id      uuid references auth.users(id) on delete set null, -- lo rellena mark_client_visit() cuando entra
  last_seen_at timestamptz,
  primary key (project_id, email)
);
create index if not exists project_clients_email_idx on public.project_clients(email);
create index if not exists project_clients_user_idx on public.project_clients(user_id);

-- Una selección por cliente y proyecto (cliente invitado, o usuario anónimo si el proyecto se abre con el enlace).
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

-- Correo verificado de quien pregunta. Se lee de auth.users y no del token: vale también si lo ha cambiado hace un momento.
create or replace function public.my_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false);
$$;

create or replace function public.is_project_client(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project_clients c where c.project_id = pid and c.email = public.my_email());
$$;

-- Única regla de acceso a un proyecto. La usan la lectura, los renders, las selecciones y las aprobaciones.
create or replace function public.can_view_project(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_project_member(pid) or exists (
    select 1 from public.projects p
    where p.id = pid and p.published and (p.access = 'link' or public.is_project_client(p.id)));
$$;

-- Lo que recibe el cliente: sin las opciones que el estudio ha ocultado ("off") ni las propuestas que las usan.
-- La primera opción de cada zona es la imagen base y no se puede ocultar.
create or replace function public.client_view(d jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare v jsonb; z jsonb; opts jsonb; views jsonb := '[]'; zones jsonb; hidden text[] := '{}';
begin
  if not jsonb_path_exists(d, '$.views[*].zones[*].opts[*] ? (@.off == true)') then return d; end if;
  for v in select e from jsonb_array_elements(d -> 'views') with ordinality t(e, n) order by n loop
    if jsonb_typeof(v -> 'zones') = 'array' then
      zones := '[]';
      for z in select e from jsonb_array_elements(v -> 'zones') with ordinality t(e, n) order by n loop
        if jsonb_typeof(z -> 'opts') = 'array' then
          select coalesce(jsonb_agg(e order by n) filter (where n = 1 or e -> 'off' is distinct from 'true'::jsonb), '[]'),
                 hidden || coalesce(array_agg((z ->> 'id') || '|' || (e ->> 'id')) filter (where n > 1 and e -> 'off' = 'true'::jsonb), '{}')
            into opts, hidden
            from jsonb_array_elements(z -> 'opts') with ordinality t(e, n);
          z := jsonb_set(z, '{opts}', opts);
        end if;
        zones := zones || jsonb_build_array(z);
      end loop;
      v := jsonb_set(v, '{zones}', zones);
    end if;
    views := views || jsonb_build_array(v);
  end loop;
  d := jsonb_set(d, '{views}', views);
  if jsonb_typeof(d -> 'looks') = 'array' then
    d := jsonb_set(d, '{looks}', (
      select coalesce(jsonb_agg(l order by n), '[]') from jsonb_array_elements(d -> 'looks') with ordinality t(l, n)
      where jsonb_typeof(l -> 'sel') is distinct from 'object'
         or not exists (select 1 from jsonb_each_text(l -> 'sel') s where s.key || '|' || s.value = any (hidden))));
  end if;
  return d;
end $$;

-- Comprueba que lo elegido está entre lo que el estudio deja disponible. Una zona bloqueada solo admite lo que traen la base o las propuestas.
create or replace function public.check_client_choice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare d jsonb; bad boolean;
begin
  if auth.uid() is null or public.is_project_member(new.project_id) then return new; end if;
  if jsonb_typeof(new.data -> 'sel') is distinct from 'object' then raise exception 'Selección no válida' using errcode = 'check_violation'; end if;
  select public.client_view(p.data) into d from public.projects p where p.id = new.project_id;
  select exists (
    select 1
    from jsonb_path_query(d, '$.views[*].zones[*]') z
    join jsonb_each_text(new.data -> 'sel') s on s.key = z ->> 'id'
    where not exists (select 1 from jsonb_path_query(z, '$.opts[*]') o where o ->> 'id' = s.value)
       or (z -> 'lock' = 'true'::jsonb and s.value is distinct from (z #>> '{opts,0,id}')
           and not exists (select 1 from jsonb_path_query(d, '$.looks[*]') l where l -> 'sel' ->> (z ->> 'id') = s.value))
  ) into bad;
  if bad then raise exception 'OPCION_NO_DISPONIBLE' using errcode = 'check_violation'; end if;
  return new;
end $$;
revoke all on function public.check_client_choice() from public, anon, authenticated;

-- Lectura de un proyecto por URL /<estudio>/<proyecto>. Devuelve fila solo a quien puede verlo
-- (can_view_project). No permite listar proyectos ajenos.
create or replace function public.get_project(studio_slug text, project_slug text)
returns table (id uuid, studio_id uuid, studio_name text, title text, data jsonb, published boolean, can_edit boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.studio_id, s.name, p.title,
         case when public.is_studio_member(s.id) then p.data else public.client_view(p.data) end, p.published,
         public.is_studio_member(s.id)
           and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
  from public.projects p join public.studios s on s.id = p.studio_id
  where s.slug = studio_slug and p.slug = project_slug
    and public.can_view_project(p.id);
$$;

-- Nombre del estudio si el proyecto existe pero pide entrar con un correo invitado; si no, nada. Decide entre «entra» y «no existe».
create or replace function public.project_gate(studio_slug text, project_slug text)
returns text language sql stable security definer set search_path = '' as $$
  select s.name from public.projects p join public.studios s on s.id = p.studio_id
  where s.slug = studio_slug and p.slug = project_slug and p.published and p.access = 'invite' and not public.can_view_project(p.id);
$$;

-- Proyectos a los que han invitado a quien pregunta.
create or replace function public.my_client_projects()
returns table (studio_slug text, studio_name text, project_slug text, title text)
language sql stable security definer set search_path = '' as $$
  select s.slug, s.name, p.slug, p.title
  from public.project_clients c join public.projects p on p.id = c.project_id join public.studios s on s.id = p.studio_id
  where c.email = public.my_email() and p.published order by c.created_at desc;
$$;

-- Apunta que el invitado ha entrado. Solo toca su propia fila.
create or replace function public.mark_client_visit(pid uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update public.project_clients c set user_id = auth.uid(), last_seen_at = now()
  where c.project_id = pid and c.email = public.my_email();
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
drop trigger if exists selections_choice on public.selections;
create trigger selections_choice before insert or update on public.selections for each row execute function public.check_client_choice();
drop trigger if exists selections_touch on public.selections;
create trigger selections_touch before update on public.selections for each row execute function public.touch_updated_at();

-- ============ Row Level Security ============

alter table public.studios        enable row level security;
alter table public.studio_members enable row level security;
alter table public.studio_invites enable row level security; -- sin políticas: solo se gestiona desde el SQL Editor
alter table public.projects       enable row level security;
alter table public.selections     enable row level security;
alter table public.project_clients enable row level security;

drop policy if exists project_clients_member on public.project_clients;
create policy project_clients_member on public.project_clients for all to authenticated
  using (public.is_project_member(project_id)) with check (public.is_project_member(project_id));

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
  with check (user_id = auth.uid() and public.can_view_project(project_id));
drop policy if exists selections_update on public.selections;
create policy selections_update on public.selections for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_project(project_id));
drop policy if exists selections_delete on public.selections;
create policy selections_delete on public.selections for delete to authenticated
  using (user_id = auth.uid() or public.is_project_member(project_id));

-- Permisos explícitos: Supabase no siempre los da por defecto en las tablas nuevas, y sin ellos RLS ni se llega a evaluar.
-- Nadie sin sesión toca las tablas directamente (la lectura pública va por get_project).
revoke all on public.studios, public.studio_members, public.studio_invites, public.projects, public.selections, public.project_clients from anon, authenticated;
grant select on public.studios, public.studio_members to authenticated;
grant select, insert, update, delete on public.projects, public.selections to authenticated;
revoke all on function public.create_my_studio(text, text) from anon, public;
grant execute on function public.create_my_studio(text, text) to authenticated;
grant execute on function public.get_project(text, text) to anon, authenticated;
grant select, delete on public.project_clients to authenticated;
grant insert (project_id, email) on public.project_clients to authenticated;
grant execute on function public.project_gate(text, text) to anon, authenticated;
revoke all on function public.my_client_projects() from anon, public;
revoke all on function public.mark_client_visit(uuid) from anon, public;
grant execute on function public.my_client_projects(), public.mark_client_visit(uuid) to authenticated;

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
      and public.can_view_project(p.id));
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
