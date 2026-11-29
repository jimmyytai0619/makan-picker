-- Each signed-in person's own lists: favourites, saved cafes (from IG/XHS),
-- hidden ("closed down") places and recent spin winners.
-- One row per place per list. `data` holds the place exactly as the app uses it.

create table public.user_places (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  list        text not null check (list in ('favourites', 'saved_cafes', 'removed', 'recent')),
  item_id     text not null check (char_length(item_id) between 1 and 100),
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 4000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, list, item_id)
);

-- Row Level Security: a person can only ever see and change THEIR OWN rows.
-- The browser uses the public (publishable) key, so these rules are the lock.
alter table public.user_places enable row level security;

create policy "read own places" on public.user_places
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own places" on public.user_places
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own places" on public.user_places
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own places" on public.user_places
  for delete to authenticated using (user_id = (select auth.uid()));

-- Signed-out visitors get nothing at all.
revoke all on public.user_places from anon;

-- A safety limit, so one account can't fill the free 500 MB database.
create function public.limit_user_places() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.user_places where user_id = new.user_id and list = new.list) >= 1000 then
    raise exception 'This list is full (1000 places)';
  end if;
  return new;
end $$;

create trigger limit_user_places before insert on public.user_places
  for each row execute function public.limit_user_places();
