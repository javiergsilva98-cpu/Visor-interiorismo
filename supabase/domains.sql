-- Dominio propio por estudio (proyectos.estudio.com). Ejecutar después de schema.sql. Se puede repetir sin romper datos.
-- Mientras no se ejecute, la opción está apagada y la web funciona igual que antes.
-- El estudio solo PIDE el dominio (active = false). Activarlo es cosa nuestra, después de añadirlo en Vercel:
--   update public.studio_domains set active = true where domain = 'proyectos.estudio.com';

create table if not exists public.studio_domains (
  domain      text primary key check (
                char_length(domain) <= 253
                and domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z]([a-z0-9-]{0,61}[a-z0-9])$'
                and domain !~ '(^|\.)vercel\.app$'),
  studio_id   uuid not null unique references public.studios(id) on delete cascade, -- uno por estudio
  active      boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.studio_domains enable row level security;

drop policy if exists studio_domains_select on public.studio_domains;
create policy studio_domains_select on public.studio_domains for select to authenticated using (public.is_studio_member(studio_id));

create or replace function public.is_studio_owner(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studio_members m where m.studio_id = sid and m.user_id = auth.uid() and m.role = 'owner');
$$;
revoke all on function public.is_studio_owner(uuid) from public, anon;
grant execute on function public.is_studio_owner(uuid) to authenticated;

drop policy if exists studio_domains_insert on public.studio_domains;
create policy studio_domains_insert on public.studio_domains for insert to authenticated with check (public.is_studio_owner(studio_id));
drop policy if exists studio_domains_delete on public.studio_domains;
create policy studio_domains_delete on public.studio_domains for delete to authenticated using (public.is_studio_owner(studio_id));

-- Sin permiso de UPDATE ni sobre la columna active: un estudio no puede activarse un dominio a sí mismo.
revoke all on public.studio_domains from anon, authenticated;
grant select, delete on public.studio_domains to authenticated;
grant insert (domain, studio_id) on public.studio_domains to authenticated;

-- Qué estudio hay detrás de un dominio. Pública (la usa proxy.ts): solo dominios activos, y solo slug y nombre.
create or replace function public.studio_by_domain(host text)
returns table (slug text, name text)
language sql stable security definer set search_path = '' as $$
  select s.slug, s.name from public.studio_domains d join public.studios s on s.id = d.studio_id
  where d.domain = lower(host) and d.active;
$$;
revoke all on function public.studio_by_domain(text) from public;
grant execute on function public.studio_by_domain(text) to anon, authenticated;
