alter table public.journal_entry_versions
  drop constraint journal_entry_versions_kind_check,
  add constraint journal_entry_versions_kind_check check (
    kind in ('starting', 'saved', 'completed', 'before_restore', 'restored', 'before_edit', 'edited')
  );

-- Keep completed entries protected from direct updates. This owner-scoped
-- operation updates the content and records its history in one transaction.
create function public.edit_completed_journal_entry(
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
  where id = p_id and owner_id = caller and status = 'completed'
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
  where id = p_id and owner_id = caller
  returning * into current_entry;

  perform public.record_journal_version(current_entry, 'edited');
  return current_entry.revision;
end;
$$;

revoke all on function public.edit_completed_journal_entry(uuid, integer, date, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.edit_completed_journal_entry(uuid, integer, date, text, text, jsonb)
  to authenticated;
