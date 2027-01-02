alter table public.journal_entries add column archived_at timestamptz;

create index journal_entries_archive_by_owner_idx
  on public.journal_entries (owner_id, archived_at desc, id desc)
  where archived_at is not null and trashed_at is null;

alter policy journal_entries_update_own_draft on public.journal_entries
  using ((select auth.uid()) = owner_id and status = 'draft' and trashed_at is null and archived_at is null)
  with check ((select auth.uid()) = owner_id and trashed_at is null and archived_at is null);

-- Archive is a visibility change. Keep the journal date and completion status.
create function public.set_journal_entry_archive(p_id uuid, p_expected_revision integer, p_archive boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_entry public.journal_entries%rowtype;
begin
  if caller is null or p_expected_revision is null or p_archive is null then return null; end if;

  select * into current_entry from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is null
  for update;

  if not found then return null; end if;

  if (current_entry.archived_at is not null) = p_archive then
    if current_entry.revision in (p_expected_revision, p_expected_revision::bigint + 1) then
      return current_entry.revision;
    end if;
    return null;
  end if;

  if current_entry.revision <> p_expected_revision then return null; end if;

  update public.journal_entries
  set archived_at = case when p_archive then now() else null end
  where id = p_id and owner_id = caller and trashed_at is null
  returning * into current_entry;

  return current_entry.revision;
end;
$$;

revoke all on function public.set_journal_entry_archive(uuid, integer, boolean) from public, anon, authenticated;
grant execute on function public.set_journal_entry_archive(uuid, integer, boolean) to authenticated;

-- Keep only identifiers so an old queued save cannot recreate deleted writing.
create table public.journal_entry_deletions (
  entry_id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade
);

create index journal_entry_deletions_owner_idx on public.journal_entry_deletions (owner_id);
alter table public.journal_entry_deletions enable row level security;
revoke all on public.journal_entry_deletions from public, anon, authenticated;
grant select on public.journal_entry_deletions to authenticated;

create policy journal_entry_deletions_select_own
on public.journal_entry_deletions for select to authenticated
using ((select auth.uid()) = owner_id);

create function public.prevent_deleted_journal_entry_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Serialize inserts and permanent deletes for the same entry UUID.
  perform pg_advisory_xact_lock(hashtextextended(new.id::text, 0));
  if exists (select 1 from public.journal_entry_deletions where entry_id = new.id) then
    raise exception using errcode = 'P0001', message = 'Journal entry was permanently deleted.';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_deleted_journal_entry_insert() from public, anon, authenticated;

create trigger prevent_deleted_journal_entry_insert
before insert on public.journal_entries
for each row execute function public.prevent_deleted_journal_entry_insert();

create function public.permanently_delete_journal_entry(p_id uuid, p_expected_revision integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_revision integer;
begin
  if caller is null or p_id is null or p_expected_revision is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));

  select revision into current_revision from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is not null
  for update;

  if not found then
    return exists (
      select 1 from public.journal_entry_deletions
      where entry_id = p_id and owner_id = caller
    );
  end if;
  if current_revision <> p_expected_revision then return false; end if;

  insert into public.journal_entry_deletions (entry_id, owner_id) values (p_id, caller);
  -- The journal history foreign key cascades the delete within this transaction.
  delete from public.journal_entries where id = p_id and owner_id = caller;
  return true;
end;
$$;

revoke all on function public.permanently_delete_journal_entry(uuid, integer) from public, anon, authenticated;
grant execute on function public.permanently_delete_journal_entry(uuid, integer) to authenticated;

-- Archived entries are read-only until unarchived.
create or replace function public.save_journal_checkpoint(
  p_id uuid,
  p_expected_revision integer,
  p_journal_date date,
  p_title text,
  p_body text,
  p_body_doc jsonb,
  p_complete boolean
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_entry public.journal_entries%rowtype;
  next_status text := case when p_complete then 'completed' else 'draft' end;
  version_kind text := case when p_complete then 'completed' else 'saved' end;
begin
  if caller is null or p_complete is null then
    return null;
  end if;

  if p_expected_revision is null then
    insert into public.journal_entries (id, owner_id, journal_date, title, body, body_doc, status)
    values (p_id, caller, p_journal_date, p_title, p_body, p_body_doc, next_status)
    on conflict (id) do nothing
    returning * into current_entry;

    if found then
      perform public.record_journal_version(current_entry, version_kind);
      return current_entry.revision;
    end if;
  end if;

  select * into current_entry from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  for update;

  if not found then return null; end if;

  -- Checkpoint an already autosaved revision or acknowledge a retry after a lost response.
  if current_entry.revision in (p_expected_revision, coalesce(p_expected_revision, 0) + 1)
    and (current_entry.journal_date, current_entry.title, current_entry.body, current_entry.body_doc, current_entry.status)
      is not distinct from (p_journal_date, p_title, p_body, p_body_doc, next_status)
  then
    perform public.record_journal_version(current_entry, version_kind);
    return current_entry.revision;
  end if;

  if current_entry.revision is distinct from p_expected_revision or current_entry.status <> 'draft' then
    return null;
  end if;

  update public.journal_entries
  set journal_date = p_journal_date, title = p_title, body = p_body,
      body_doc = p_body_doc, status = next_status
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  returning * into current_entry;

  perform public.record_journal_version(current_entry, version_kind);
  return current_entry.revision;
end;
$$;

create or replace function public.restore_journal_version(
  p_id uuid,
  p_version integer,
  p_expected_revision integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_entry public.journal_entries%rowtype;
  previous_version public.journal_entry_versions%rowtype;
begin
  if caller is null then return null; end if;

  select * into current_entry from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  for update;

  if not found then return null; end if;

  if current_entry.revision is distinct from p_expected_revision then
    if current_entry.revision = p_expected_revision + 1 and exists (
      select 1 from public.journal_entry_versions
      where entry_id = p_id and revision = current_entry.revision
        and kind = 'restored' and restored_from_revision = p_version
    ) then
      return current_entry.revision;
    end if;
    return null;
  end if;

  select * into previous_version from public.journal_entry_versions
  where entry_id = p_id and revision = p_version;

  if not found or previous_version.revision = current_entry.revision then return null; end if;

  perform public.record_journal_version(current_entry, 'before_restore');

  update public.journal_entries
  set journal_date = previous_version.journal_date, title = previous_version.title,
      body = previous_version.body, body_doc = previous_version.body_doc, status = previous_version.status
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  returning * into current_entry;

  perform public.record_journal_version(current_entry, 'restored', previous_version.revision);
  return current_entry.revision;
end;
$$;

create or replace function public.edit_completed_journal_entry(
  p_id uuid,
  p_expected_revision integer,
  p_journal_date date,
  p_title text,
  p_body text,
  p_body_doc jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_entry public.journal_entries%rowtype;
begin
  if caller is null or p_expected_revision is null then return null; end if;

  select * into current_entry from public.journal_entries
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null and status = 'completed'
  for update;

  if not found then return null; end if;

  if current_entry.revision in (p_expected_revision, p_expected_revision::bigint + 1)
    and (current_entry.journal_date, current_entry.title, current_entry.body, current_entry.body_doc)
      is not distinct from (p_journal_date, p_title, p_body, p_body_doc)
  then
    return current_entry.revision;
  end if;

  if current_entry.revision <> p_expected_revision then return null; end if;

  perform public.record_journal_version(current_entry, 'before_edit');

  update public.journal_entries
  set journal_date = p_journal_date, title = p_title, body = p_body, body_doc = p_body_doc
  where id = p_id and owner_id = caller and trashed_at is null and archived_at is null
  returning * into current_entry;

  perform public.record_journal_version(current_entry, 'edited');
  return current_entry.revision;
end;
$$;
