create table public.poems (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date_written date not null check (date_written between date '0001-01-01' and date '9999-12-31'),
  title text check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 100000),
  status text not null default 'draft' check (status in ('draft', 'completed')),
  favorite boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint completed_poems_have_content
    check (status = 'draft' or body ~ '[^[:space:]]')
);

create index poems_owner_date_idx
  on public.poems (owner_id, date_written desc, id desc);

create function public.set_poem_revision()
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

revoke all on function public.set_poem_revision() from public, anon, authenticated;

create trigger set_poem_revision
before update on public.poems
for each row execute function public.set_poem_revision();

alter table public.poems enable row level security;

revoke all on public.poems from public, anon, authenticated;
grant select on public.poems to authenticated;
grant insert (id, date_written, title, body, status, favorite) on public.poems to authenticated;
grant update (date_written, title, body, status, favorite) on public.poems to authenticated;

create policy poems_select_own
on public.poems for select to authenticated
using ((select auth.uid()) = owner_id);

create policy poems_insert_own
on public.poems for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy poems_update_own
on public.poems for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
