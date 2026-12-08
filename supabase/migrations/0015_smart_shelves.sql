-- Smart shelves: saved rules that fill a shelf automatically (e.g. "five-star books").
-- A smart shelf holds only the rules, never copies of books, so it can't change where books stand.
-- Additive and safe to run more than once. To undo: supabase/rollbacks/0015_smart_shelves_down.sql
-- (this deletes the saved smart shelves only). Private: row level security, and no public function reads it.

create table if not exists public.smart_shelves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  rules jsonb not null default '{}'::jsonb check (jsonb_typeof(rules) = 'object'),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists smart_shelves_user_idx on public.smart_shelves (user_id, position);

-- public.touch_updated_at() was created in 0001.
drop trigger if exists smart_shelves_touch on public.smart_shelves;
create trigger smart_shelves_touch before update on public.smart_shelves
  for each row execute function public.touch_updated_at();

alter table public.smart_shelves enable row level security;
drop policy if exists "own smart shelves" on public.smart_shelves;
create policy "own smart shelves" on public.smart_shelves
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
