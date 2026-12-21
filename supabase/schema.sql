-- Liste de courses — schéma Supabase. À exécuter dans le SQL Editor (idempotent).

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text
);

create table if not exists public.lists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  invite_code text not null unique default encode(gen_random_bytes(9), 'hex'),
  created_at timestamptz not null default now()
);

create table if not exists public.list_members (
  list_id uuid not null references public.lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists(id) on delete cascade,
  group_id uuid references public.groups(id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  quantity text,
  checked boolean not null default false,
  checked_at timestamptz,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists items_list_idx on public.items(list_id);
create index if not exists groups_list_idx on public.groups(list_id);
create index if not exists members_user_idx on public.list_members(user_id);

-- Un item ne peut référencer qu'un groupe de sa propre liste.
create or replace function public.check_item_group() returns trigger
language plpgsql as $$
begin
  if new.group_id is not null and not exists (
    select 1 from public.groups g where g.id = new.group_id and g.list_id = new.list_id
  ) then
    raise exception 'group does not belong to list';
  end if;
  return new;
end $$;
drop trigger if exists items_check_group on public.items;
create trigger items_check_group before insert or update on public.items
  for each row execute function public.check_item_group();

-- security definer : évite la récursion de RLS
create or replace function public.is_list_member(lid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.list_members where list_id = lid and user_id = auth.uid());
$$;

create or replace function public.add_owner_as_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.list_members(list_id, user_id) values (new.id, new.owner_id);
  return new;
end $$;
drop trigger if exists lists_add_owner on public.lists;
create trigger lists_add_owner after insert on public.lists
  for each row execute function public.add_owner_as_member();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, display_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
          new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- RPC ---------------------------------------------------------------
create or replace function public.join_list(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into lid from public.lists where invite_code = code;
  if lid is null then raise exception 'invalid code'; end if;
  insert into public.list_members(list_id, user_id) values (lid, auth.uid())
    on conflict do nothing;
  return lid;
end $$;

create or replace function public.regenerate_invite_code(lid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text := encode(gen_random_bytes(9), 'hex');
begin
  update public.lists set invite_code = c where id = lid and owner_id = auth.uid();
  if not found then raise exception 'forbidden'; end if;
  return c;
end $$;

-- Liste des membres avec profil (lecture réservée aux membres)
create or replace function public.list_members_with_profile(lid uuid)
returns table (user_id uuid, display_name text, avatar_url text, is_owner boolean)
language sql security definer stable set search_path = public as $$
  select m.user_id, p.display_name, p.avatar_url, (l.owner_id = m.user_id)
  from public.list_members m
  join public.lists l on l.id = m.list_id
  left join public.profiles p on p.id = m.user_id
  where m.list_id = lid and public.is_list_member(lid);
$$;

revoke all on function public.join_list(text) from public, anon;
revoke all on function public.regenerate_invite_code(uuid) from public, anon;
revoke all on function public.list_members_with_profile(uuid) from public, anon;
grant execute on function public.join_list(text) to authenticated;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;
grant execute on function public.list_members_with_profile(uuid) to authenticated;

-- Droits ------------------------------------------------------------
-- Les GRANT ouvrent l'accès aux tables, la RLS (ci-dessous) filtre ensuite les lignes.
-- Rien pour anon : il faut être connecté.
grant usage on schema public to authenticated;
revoke all on public.profiles, public.lists, public.list_members, public.groups, public.items from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.lists to authenticated;
grant select, delete on public.list_members to authenticated; -- ajout via join_list / trigger
grant select, insert, update, delete on public.groups, public.items to authenticated;
grant execute on function public.is_list_member(uuid) to authenticated; -- utilisée par les policies

-- RLS ---------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.groups enable row level security;
alter table public.items enable row level security;

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid());

drop policy if exists lists_select on public.lists;
create policy lists_select on public.lists for select to authenticated
  using (public.is_list_member(id) or owner_id = auth.uid());
drop policy if exists lists_insert on public.lists;
create policy lists_insert on public.lists for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists lists_update on public.lists;
create policy lists_update on public.lists for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists lists_delete on public.lists;
create policy lists_delete on public.lists for delete to authenticated using (owner_id = auth.uid());

drop policy if exists members_select on public.list_members;
create policy members_select on public.list_members for select to authenticated
  using (public.is_list_member(list_id));
drop policy if exists members_delete on public.list_members;
create policy members_delete on public.list_members for delete to authenticated
  using (user_id = auth.uid()
         or exists (select 1 from public.lists l where l.id = list_id and l.owner_id = auth.uid()));

drop policy if exists groups_all on public.groups;
create policy groups_all on public.groups for all to authenticated
  using (public.is_list_member(list_id)) with check (public.is_list_member(list_id));

drop policy if exists items_all on public.items;
create policy items_all on public.items for all to authenticated
  using (public.is_list_member(list_id)) with check (public.is_list_member(list_id));

-- Realtime ----------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['lists','list_members','groups','items'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
