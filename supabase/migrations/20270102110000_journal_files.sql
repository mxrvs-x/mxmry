insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal-files', 'journal-files', false, 4194304, array['application/pdf', 'text/plain']);

-- The shared owner/entry check takes the three UUIDs. File objects append a
-- restricted filename after those UUIDs so listings can display it.
create function public.journal_file_access(p_name text, p_operation text)
returns boolean
language sql
set search_path = ''
as $$
  select case
    when substr(p_name, 111) ~ '^-[A-Za-z0-9_-]{1,100}[.](pdf|txt)$'
    then public.journal_photo_access(left(p_name, 110), p_operation)
    else false
  end;
$$;

revoke all on function public.journal_file_access(text, text) from public, anon, authenticated;
grant execute on function public.journal_file_access(text, text) to authenticated;

create policy journal_files_select on storage.objects
for select to authenticated
using (bucket_id = 'journal-files' and public.journal_file_access(name, 'select'));

create policy journal_files_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'journal-files' and public.journal_file_access(name, 'insert'));

create policy journal_files_delete on storage.objects
for delete to authenticated
using (bucket_id = 'journal-files' and public.journal_file_access(name, 'delete'));

create or replace function public.guard_journal_photo_purge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.photo_purge_started_at is not null and new.trashed_at is null then
      raise exception using errcode = 'P0001', message = 'Journal attachment purge is in progress.';
    end if;
    return new;
  end if;

  if exists (
    select 1 from storage.objects
    where bucket_id in ('journal-photos', 'journal-files')
      and name like old.owner_id::text || '/' || old.id::text || '/%'
  ) then
    raise exception using errcode = 'P0001', message = 'Remove the journal attachments through Storage first.';
  end if;
  return old;
end;
$$;
