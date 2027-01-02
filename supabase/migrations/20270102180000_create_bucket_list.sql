create table public.bucket_list_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) <= 80 and name ~ '[^[:space:]]'),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id)
);

create unique index bucket_list_categories_owner_name_idx
  on public.bucket_list_categories (owner_id, lower(btrim(name)));

create table public.bucket_list_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid,
  title text not null check (char_length(title) <= 200 and title ~ '[^[:space:]]'),
  description text,
  motivation text,
  notes text,
  date_added date not null default ((now() at time zone 'Asia/Manila')::date)
    check (date_added between date '0001-01-01' and date '9999-12-31'),
  target_date date check (target_date between date '0001-01-01' and date '9999-12-31'),
  completion_date date check (completion_date between date '0001-01-01' and date '9999-12-31'),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed', 'on_hold', 'cancelled')),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bucket_list_items_own_category
    foreign key (owner_id, category_id) references public.bucket_list_categories (owner_id, id)
    on delete set null (category_id),
  constraint bucket_list_items_completed_have_date
    check (status <> 'completed' or completion_date is not null)
);

create index bucket_list_items_owner_date_idx
  on public.bucket_list_items (owner_id, date_added desc, id desc);
create index bucket_list_items_owner_category_idx
  on public.bucket_list_items (owner_id, category_id);

create function public.set_bucket_list_revision()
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

revoke all on function public.set_bucket_list_revision() from public, anon, authenticated;

create trigger set_bucket_list_category_revision
before update on public.bucket_list_categories
for each row execute function public.set_bucket_list_revision();

create trigger set_bucket_list_item_revision
before update on public.bucket_list_items
for each row execute function public.set_bucket_list_revision();

alter table public.bucket_list_categories enable row level security;
alter table public.bucket_list_items enable row level security;

revoke all on public.bucket_list_categories, public.bucket_list_items from public, anon, authenticated;
grant select, delete on public.bucket_list_categories to authenticated;
grant insert (id, name), update (name) on public.bucket_list_categories to authenticated;
grant select on public.bucket_list_items to authenticated;
grant insert (id, category_id, title, description, motivation, notes, date_added, target_date, completion_date, priority, status),
  update (category_id, title, description, motivation, notes, date_added, target_date, completion_date, priority, status)
on public.bucket_list_items to authenticated;

create policy bucket_list_categories_select_own
on public.bucket_list_categories for select to authenticated
using ((select auth.uid()) = owner_id);

create policy bucket_list_categories_insert_own
on public.bucket_list_categories for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy bucket_list_categories_update_own
on public.bucket_list_categories for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

create policy bucket_list_categories_delete_own
on public.bucket_list_categories for delete to authenticated
using ((select auth.uid()) = owner_id);

create policy bucket_list_items_select_own
on public.bucket_list_items for select to authenticated
using ((select auth.uid()) = owner_id);

create policy bucket_list_items_insert_own
on public.bucket_list_items for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy bucket_list_items_update_own
on public.bucket_list_items for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);
