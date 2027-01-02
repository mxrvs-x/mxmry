create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  journal_date date not null check (journal_date between date '0001-01-01' and date '9999-12-31'),
  title text check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 100000),
  status text not null default 'draft' check (status in ('draft', 'completed')),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint completed_journal_entries_have_content
    check (status = 'draft' or body ~ '[^[:space:]]')
);

create index journal_entries_owner_status_updated_idx
  on public.journal_entries (owner_id, status, updated_at desc, id desc);

create function public.set_journal_entry_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_journal_entry_revision() from public, anon, authenticated;

create trigger set_journal_entry_revision
before update on public.journal_entries
for each row execute function public.set_journal_entry_revision();

alter table public.journal_entries enable row level security;

revoke all on public.journal_entries from public, anon, authenticated;
grant select on public.journal_entries to authenticated;
grant insert (id, journal_date, title, body) on public.journal_entries to authenticated;
grant update (journal_date, title, body) on public.journal_entries to authenticated;

create policy journal_entries_select_own
on public.journal_entries for select to authenticated
using ((select auth.uid()) = owner_id);

create policy journal_entries_insert_own_draft
on public.journal_entries for insert to authenticated
with check ((select auth.uid()) = owner_id and status = 'draft');

create policy journal_entries_update_own_draft
on public.journal_entries for update to authenticated
using ((select auth.uid()) = owner_id and status = 'draft')
with check ((select auth.uid()) = owner_id and status = 'draft');
