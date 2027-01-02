create table public.journal_entry_versions (
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  revision integer not null check (revision > 0),
  journal_date date not null,
  title text,
  body text not null,
  body_doc jsonb,
  status text not null check (status in ('draft', 'completed')),
  kind text not null check (kind in ('starting', 'saved', 'completed', 'before_restore', 'restored')),
  restored_from_revision integer,
  saved_at timestamptz not null default now(),
  primary key (entry_id, revision),
  check ((kind = 'restored') = (restored_from_revision is not null))
);

alter table public.journal_entry_versions enable row level security;

revoke all on public.journal_entry_versions from public, anon, authenticated;
grant select on public.journal_entry_versions to authenticated;

create policy journal_versions_select_own
on public.journal_entry_versions for select to authenticated
using (exists (
  select 1 from public.journal_entries as entry
  where entry.id = entry_id and entry.owner_id = (select auth.uid())
));

insert into public.journal_entry_versions
  (entry_id, revision, journal_date, title, body, body_doc, status, kind, saved_at)
select id, revision, journal_date, title, body, body_doc, status, 'starting', updated_at
from public.journal_entries;

create function public.record_journal_version(
  entry public.journal_entries,
  version_kind text,
  from_revision integer default null
)
returns void
language sql
set search_path = ''
as $$
  insert into public.journal_entry_versions
    (entry_id, revision, journal_date, title, body, body_doc, status, kind, restored_from_revision)
  values
    (entry.id, entry.revision, entry.journal_date, entry.title, entry.body, entry.body_doc,
     entry.status, version_kind, from_revision)
  on conflict (entry_id, revision) do nothing;
$$;

revoke all on function public.record_journal_version(public.journal_entries, text, integer)
  from public, anon, authenticated;

-- Explicit saves record the entry and its checkpoint in the same transaction.
-- The function can append to history, which clients can only read.
create function public.save_journal_checkpoint(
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
  where id = p_id and owner_id = caller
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
  where id = p_id and owner_id = caller
  returning * into current_entry;

  perform public.record_journal_version(current_entry, version_kind);
  return current_entry.revision;
end;
$$;

revoke all on function public.save_journal_checkpoint(uuid, integer, date, text, text, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.save_journal_checkpoint(uuid, integer, date, text, text, jsonb, boolean)
  to authenticated;

-- Restoring can replace a completed entry. Keep this operation behind an
-- explicit owner check and record both snapshots before committing.
create function public.restore_journal_version(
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
  where id = p_id and owner_id = caller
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
  where id = p_id and owner_id = caller
  returning * into current_entry;

  perform public.record_journal_version(current_entry, 'restored', previous_version.revision);
  return current_entry.revision;
end;
$$;

revoke all on function public.restore_journal_version(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.restore_journal_version(uuid, integer, integer) to authenticated;
