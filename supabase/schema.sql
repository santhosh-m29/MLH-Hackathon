-- AR BuildVision Supabase schema
-- Enables Row Level Security so each user accesses only their own blueprints and images.

create table if not exists public.blueprints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  image_path text not null,
  plan_json jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists blueprints_user_id_created_at_idx
  on public.blueprints (user_id, created_at desc);

alter table public.blueprints enable row level security;

drop policy if exists "Users can view their own blueprints" on public.blueprints;
create policy "Users can view their own blueprints"
  on public.blueprints
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own blueprints" on public.blueprints;
create policy "Users can insert their own blueprints"
  on public.blueprints
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own blueprints" on public.blueprints;
create policy "Users can update their own blueprints"
  on public.blueprints
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own blueprints" on public.blueprints;
create policy "Users can delete their own blueprints"
  on public.blueprints
  for delete
  using (auth.uid() = user_id);

-- Private storage bucket for uploaded blueprint images (max 4 MB, PNG/JPEG only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'blueprints',
  'blueprints',
  false,
  4194304,
  array['image/png', 'image/jpeg']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 4194304,
      allowed_mime_types = array['image/png', 'image/jpeg'];

-- Storage RLS: each user can only access objects under "<user_id>/...".
drop policy if exists "Users can view their own blueprint images" on storage.objects;
create policy "Users can view their own blueprint images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'blueprints'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload their own blueprint images" on storage.objects;
create policy "Users can upload their own blueprint images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'blueprints'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete their own blueprint images" on storage.objects;
create policy "Users can delete their own blueprint images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'blueprints'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
