-- Carga la Vivienda Olivo (ficticia) en un estudio, con respuestas de clientes de ejemplo. Falla si el estudio ya la tiene.
-- Antes hay que dejar vivienda-olivo.json en una tabla temporal:  create temp table ejemplo as select '<json>'::jsonb as doc, '<slug del estudio>' as estudio;
-- Los clientes de ejemplo son usuarios anónimos sin acceso posible, marcados con raw_user_meta_data.ejemplo = true.
do $$
declare
  d jsonb; st public.studios; pid uuid; marta uuid; robles uuid; pablo uuid; aid uuid;
begin
  select e.doc into strict d from ejemplo e;
  select s.* into strict st from public.studios s join ejemplo e on e.estudio = s.slug;

  insert into public.projects(studio_id, slug, title, client_name, data, published)
  values (st.id, 'vivienda-olivo', d #>> '{project,title}', 'Clientes de ejemplo', jsonb_set(d -> 'project', '{studio}', to_jsonb(st.name)), true)
  returning id into pid;

  marta := gen_random_uuid(); robles := gen_random_uuid(); pablo := gen_random_uuid();
  insert into auth.users(id, aud, role, is_anonymous, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                         confirmation_token, recovery_token, email_change_token_new, email_change)
  select u, 'authenticated', 'authenticated', true, '{}', '{"ejemplo": true}', now(), now(), '', '', '', ''
  from unnest(array[marta, robles, pablo]) u;

  -- El disparador pone versión, fecha y estado; las fechas y respuestas de ejemplo se escriben después.
  insert into public.approvals(project_id, user_id, name, data, total)
  values (pid, robles, d #>> '{robles,0,name}', d #> '{robles,0,data}', (d #>> '{robles,0,total}')::numeric) returning id into aid;
  update public.approvals set created_at = now() - interval '4 days', status = 'ok', reply = 'Confirmado. Os llamamos el lunes para firmar el presupuesto.' where id = aid;

  insert into public.approvals(project_id, user_id, name, data, total)
  values (pid, marta, d #>> '{marta,0,name}', d #> '{marta,0,data}', (d #>> '{marta,0,total}')::numeric) returning id into aid;
  update public.approvals set created_at = now() - interval '2 days', status = 'changes', reply = 'El sofá terracota está agotado hasta marzo. ¿Miráis otra tapicería? La muestra del azul os la llevamos a la visita.' where id = aid;

  insert into public.approvals(project_id, user_id, name, data, total)
  values (pid, marta, d #>> '{marta,1,name}', d #> '{marta,1,data}', (d #>> '{marta,1,total}')::numeric) returning id into aid;
  update public.approvals set created_at = now() - interval '3 hours' where id = aid;

  insert into public.selections(project_id, user_id, data, total, updated_at)
  values (pid, pablo, (d #> '{pablo,data}') || jsonb_build_object('at', (extract(epoch from now() - interval '1 day') * 1000)::bigint), (d #>> '{pablo,total}')::numeric, now() - interval '1 day');
end $$;
