-- Proves Row Level Security on user_places: person B can't see, change, delete
-- or forge person A's rows. Everything runs in one transaction that ends with
-- an error on purpose, so nothing is kept. Run:
--   supabase db query --remote=dsglmibryexsyjdyalfi --yes -f supabase/tests/rls_user_places.sql
-- Expect: RLS_RESULT a_sees=1 b_sees=0 b_changed=0 b_deleted=0 b_forge_insert=blocked
do $$
declare
  a uuid := '00000000-0000-4000-8000-00000000000a';
  b uuid := '00000000-0000-4000-8000-00000000000b';
  a_sees int; b_sees int; b_changed int; b_deleted int; b_forge text := 'allowed';
begin
  insert into auth.users (id, aud, role, email) values (a, 'authenticated', 'authenticated', 'rls-a@test.invalid'), (b, 'authenticated', 'authenticated', 'rls-b@test.invalid');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.user_places (list, item_id, data) values ('favourites', 'osm-node-1', '{"id":"osm-node-1","name":"A cafe"}');
  select count(*) into a_sees from public.user_places;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into b_sees from public.user_places;
  update public.user_places set data = '{"id":"x","name":"hacked"}' where user_id = a; get diagnostics b_changed = row_count;
  delete from public.user_places where user_id = a; get diagnostics b_deleted = row_count;
  begin
    insert into public.user_places (user_id, list, item_id, data) values (a, 'favourites', 'osm-node-2', '{"id":"osm-node-2","name":"forged"}');
  exception when others then b_forge := 'blocked';
  end;
  raise exception 'RLS_RESULT a_sees=% b_sees=% b_changed=% b_deleted=% b_forge_insert=%', a_sees, b_sees, b_changed, b_deleted, b_forge;
end $$;
