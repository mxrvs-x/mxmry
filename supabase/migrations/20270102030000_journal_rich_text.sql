alter table public.journal_entries add column body_doc jsonb;

alter table public.journal_entries add constraint journal_body_doc_shape check (
  body_doc is null or (
    jsonb_typeof(body_doc) = 'object'
    and (body_doc->>'type') is not distinct from 'doc'
    and jsonb_typeof(body_doc->'content') is not distinct from 'array'
    and octet_length(body_doc::text) <= 600000
  )
);

grant insert (body_doc), update (body_doc) on public.journal_entries to authenticated;

create or replace function public.set_journal_entry_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Plain-text clients can update the body without leaving stale formatting attached.
  if new.body is distinct from old.body and new.body_doc is not distinct from old.body_doc then
    new.body_doc := null;
  end if;
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;
