-- AR BuildVision Supabase schema (stub)
-- Enables Row Level Security so each user accesses only their own blueprints.

create table if not exists public.blueprints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  image_path text not null,
  plan_json jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.blueprints enable row level security;

create policy "Users can view their own blueprints"
  on public.blueprints
  for select
  using (auth.uid() = user_id);

create policy "Users can insert their own blueprints"
  on public.blueprints
  for insert
  with check (auth.uid() = user_id);

create policy "Users can delete their own blueprints"
  on public.blueprints
  for delete
  using (auth.uid() = user_id);
