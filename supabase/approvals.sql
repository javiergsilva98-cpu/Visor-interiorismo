-- Aprobaciones de la selección (paso 3 del visor). Ejecutar después de schema.sql. Se puede repetir sin romper datos.
-- Cada fila es una copia cerrada: el cliente la crea y no puede editarla ni borrarla; el estudio solo escribe estado y respuesta.

create table if not exists public.approvals (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid default auth.uid() references auth.users(id) on delete set null, -- limpiar usuarios anónimos no borra lo aprobado
  version     integer not null,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 131072),
  total       numeric(12,2),
  status      text not null default 'new' check (status in ('new','ok','changes')),
  reply       text check (char_length(reply) <= 2000),
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (project_id, user_id, version)
);
create index if not exists approvals_user_idx on public.approvals(user_id);

-- Versión, fecha y estado los decide el servidor, no el navegador del cliente.
create or replace function public.approvals_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.project_id::text || new.user_id::text, 0));
  select coalesce(max(a.version), 0) + 1 into new.version
    from public.approvals a where a.project_id = new.project_id and a.user_id = new.user_id;
  if new.version > 50 then raise exception 'Demasiadas versiones aprobadas en este proyecto'; end if;
  new.created_at := now(); new.status := 'new'; new.reply := null; new.reviewed_at := null;
  return new;
end $$;

create or replace function public.approvals_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status or new.reply is distinct from old.reply then new.reviewed_at := now(); end if;
  return new;
end $$;

revoke all on function public.approvals_before_insert() from public, anon, authenticated;
revoke all on function public.approvals_before_update() from public, anon, authenticated;

drop trigger if exists approvals_insert on public.approvals;
create trigger approvals_insert before insert on public.approvals for each row execute function public.approvals_before_insert();
drop trigger if exists approvals_choice on public.approvals; -- solo se aprueba lo que el estudio deja disponible
create trigger approvals_choice before insert on public.approvals for each row execute function public.check_client_choice();
drop trigger if exists approvals_update on public.approvals;
create trigger approvals_update before update on public.approvals for each row execute function public.approvals_before_update();

alter table public.approvals enable row level security;

drop policy if exists approvals_select on public.approvals;
create policy approvals_select on public.approvals for select to authenticated
  using (user_id = (select auth.uid()) or public.is_project_member(project_id));
drop policy if exists approvals_insert on public.approvals;
create policy approvals_insert on public.approvals for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_view_project(project_id));
drop policy if exists approvals_update on public.approvals;
create policy approvals_update on public.approvals for update to authenticated
  using (public.is_project_member(project_id)) with check (public.is_project_member(project_id));
drop policy if exists approvals_delete on public.approvals; -- el estudio puede borrar (derecho de supresión, RGPD)
create policy approvals_delete on public.approvals for delete to authenticated using (public.is_project_member(project_id));

-- Permisos por columna: nadie cambia lo aprobado, ni siquiera el estudio.
revoke all on public.approvals from anon, authenticated;
grant select, delete on public.approvals to authenticated;
grant insert (project_id, user_id, name, data, total) on public.approvals to authenticated;
grant update (status, reply) on public.approvals to authenticated;

drop function if exists public.is_project_published(uuid); -- sustituida por can_view_project()
