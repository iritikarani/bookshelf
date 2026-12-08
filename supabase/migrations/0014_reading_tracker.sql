-- Reading Tracker: reading sessions (a historical log) and personal reading goals.
-- Additive and safe to run more than once; it changes no existing table or row.
-- To undo: supabase/rollbacks/0014_reading_tracker_down.sql (this deletes the logged sessions and goals).
--
-- Privacy: both tables are private. Row level security lets a reader see and change only their own
-- rows, and neither table is read by get_public_shelf() or any other public function, so a public
-- shelf can never expose sessions or goals. (The yearly book goal stays on profiles.reading_goal.)

-- ───────────────────────── reading_sessions ─────────────────────────
-- One row per sitting: which book, which pages, when, and optionally how long.
-- pages_read is computed from the page range, so it can never disagree with it.
create table if not exists public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  session_date date not null default current_date,
  start_page integer not null check (start_page >= 0),
  end_page integer not null,
  pages_read integer generated always as (end_page - start_page) stored,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 0 and 1440),
  note text check (note is null or char_length(note) <= 500),
  -- Made once per form by the app, so a double tap or a retry can't save the same session twice.
  client_id text check (client_id is null or char_length(client_id) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reading_sessions_page_range check (end_page > start_page and end_page <= 100000)
);

create unique index if not exists reading_sessions_client_uq
  on public.reading_sessions (user_id, client_id) where client_id is not null;
create index if not exists reading_sessions_user_date_idx on public.reading_sessions (user_id, session_date desc);
create index if not exists reading_sessions_book_idx on public.reading_sessions (book_id);

-- ───────────────────────── reading_goals ─────────────────────────
-- A recurring target per period and measure, e.g. day/pages = 20 or week/minutes = 180.
-- A goal can be switched off without losing its number. (Yearly books: profiles.reading_goal.)
create table if not exists public.reading_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period text not null check (period in ('day', 'week', 'month')),
  metric text not null check (metric in ('books', 'pages', 'minutes')),
  target integer not null check (target between 1 and 100000),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period, metric)
);

-- ───────────────────────── updated_at ─────────────────────────
-- public.touch_updated_at() was created in 0001.
drop trigger if exists reading_sessions_touch on public.reading_sessions;
create trigger reading_sessions_touch before update on public.reading_sessions
  for each row execute function public.touch_updated_at();
drop trigger if exists reading_goals_touch on public.reading_goals;
create trigger reading_goals_touch before update on public.reading_goals
  for each row execute function public.touch_updated_at();

-- ───────────────────────── row level security ─────────────────────────
alter table public.reading_sessions enable row level security;
alter table public.reading_goals enable row level security;

drop policy if exists "own sessions" on public.reading_sessions;
create policy "own sessions" on public.reading_sessions
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    -- a session can only be logged against one of your own books
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid())
  );

drop policy if exists "own goals" on public.reading_goals;
create policy "own goals" on public.reading_goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
