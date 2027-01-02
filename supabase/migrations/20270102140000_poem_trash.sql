alter table public.poems add column trashed_at timestamptz;

create index poems_owner_trash_idx on public.poems (owner_id, trashed_at desc, id desc)
where trashed_at is not null;

alter policy poems_update_own on public.poems
using ((select auth.uid()) = owner_id and trashed_at is null)
with check ((select auth.uid()) = owner_id and trashed_at is null);

-- Keep identifiers only so an old create request cannot recreate a deleted poem.
create table public.poem_deletions (
  poem_id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade
);

create index poem_deletions_owner_idx on public.poem_deletions (owner_id);
alter table public.poem_deletions enable row level security;
revoke all on public.poem_deletions from public, anon, authenticated;

create function public.prevent_deleted_poem_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.id::text, 1));
  if exists (select 1 from public.poem_deletions where poem_id = new.id) then
    raise exception using errcode = 'P0001', message = 'Poem was permanently deleted.';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_deleted_poem_insert() from public, anon, authenticated;

create trigger prevent_deleted_poem_insert
before insert on public.poems
for each row execute function public.prevent_deleted_poem_insert();

create function public.change_poem_trash(p_id uuid, p_expected_revision integer, p_operation text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_revision integer;
  in_trash boolean;
begin
  if caller is null or p_id is null or p_expected_revision is null or p_expected_revision < 1
    or p_operation is null or p_operation not in ('trash', 'restore', 'delete')
  then
    return false;
  end if;

  if p_operation = 'delete' then
    perform pg_advisory_xact_lock(hashtextextended(p_id::text, 1));
  end if;
  select revision, trashed_at is not null into current_revision, in_trash
  from public.poems where id = p_id and owner_id = caller
  for update;

  if not found then
    return p_operation = 'delete' and exists (
      select 1 from public.poem_deletions where poem_id = p_id and owner_id = caller
    );
  end if;

  if p_operation = 'delete' then
    if not in_trash or current_revision <> p_expected_revision then return false; end if;
    insert into public.poem_deletions (poem_id, owner_id) values (p_id, caller);
    delete from public.poems where id = p_id and owner_id = caller;
    return true;
  end if;

  if in_trash = (p_operation = 'trash') then
    return current_revision in (p_expected_revision, p_expected_revision::bigint + 1);
  end if;
  if current_revision <> p_expected_revision then return false; end if;

  update public.poems
  set trashed_at = case when p_operation = 'trash' then now() else null end
  where id = p_id and owner_id = caller;
  return true;
end;
$$;

revoke all on function public.change_poem_trash(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.change_poem_trash(uuid, integer, text) to authenticated;
