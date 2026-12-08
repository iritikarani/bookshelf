-- Collection Manager: editions, owned/borrowed copies, storage locations, lending and a wishlist.
-- Additive and safe to run more than once; existing rows are untouched.
-- To undo: supabase/rollbacks/0016_collection_manager_down.sql (deletes copies, editions, locations,
-- loans, the wishlist and the three new book columns).
--
-- Model: a row in `books` is still your one catalogue entry for a title. A title can have several
-- editions (book_editions) and several copies (book_copies: physical, ebook or audiobook, owned or
-- borrowed). One title with three editions is one book with three copies, never three books.
--
-- Money: every price is stored with its currency and is never added across currencies.
-- Privacy: every table is private (row level security) and no public function reads them.
-- Note: books.series / series_order / language are ordinary catalogue fields. get_public_shelf()
-- returns whole book rows, so on a public shelf they show alongside title and author.

alter table public.books add column if not exists language text check (language is null or char_length(language) <= 40);
alter table public.books add column if not exists series text check (series is null or char_length(series) <= 120);
alter table public.books add column if not exists series_order numeric(6, 2) check (series_order is null or series_order >= 0);

-- ───────────── locations ─────────────
create table if not exists public.book_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists book_locations_name_uq on public.book_locations (user_id, lower(name));

-- ───────────── editions ─────────────
create table if not exists public.book_editions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  label text check (label is null or char_length(label) <= 120),
  isbn10 text check (isbn10 is null or isbn10 ~ '^[0-9]{9}[0-9X]$'),
  isbn13 text check (isbn13 is null or isbn13 ~ '^[0-9]{13}$'),
  publisher text check (publisher is null or char_length(publisher) <= 120),
  publication_date date,
  language text check (language is null or char_length(language) <= 40),
  page_count integer check (page_count is null or page_count between 1 and 100000),
  format text check (format is null or format in ('physical', 'ebook', 'audiobook')),
  cover_url text check (cover_url is null or (char_length(cover_url) <= 600 and cover_url ~* '^https?://')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists book_editions_isbn13_uq on public.book_editions (user_id, isbn13) where isbn13 is not null;
create index if not exists book_editions_book_idx on public.book_editions (book_id);

-- ───────────── copies ─────────────
create table if not exists public.book_copies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  edition_id uuid references public.book_editions (id) on delete set null,
  format text not null default 'physical' check (format in ('physical', 'ebook', 'audiobook')),
  -- "Lent" is not an ownership state: it is an open loan on an owned copy (book_loans).
  ownership text not null default 'owned' check (ownership in ('owned', 'borrowed', 'gifted', 'sold', 'archived')),
  purchase_date date,
  purchase_price numeric(12, 2) check (purchase_price is null or purchase_price >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  purchase_source text check (purchase_source is null or char_length(purchase_source) <= 120),
  condition text check (condition is null or condition in ('new', 'like_new', 'good', 'fair', 'poor')),
  location_id uuid references public.book_locations (id) on delete set null,
  shelf_name text check (shelf_name is null or char_length(shelf_name) <= 60),
  storage_box text check (storage_box is null or char_length(storage_box) <= 60),
  signed boolean not null default false,
  special_edition boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- a price without a currency can't be added up safely
  constraint book_copies_price_needs_currency check (purchase_price is null or currency is not null)
);
create index if not exists book_copies_user_idx on public.book_copies (user_id);
create index if not exists book_copies_book_idx on public.book_copies (book_id);

-- ───────────── loans (you lent it, or you borrowed it) ─────────────
create table if not exists public.book_loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  copy_id uuid not null references public.book_copies (id) on delete cascade,
  direction text not null check (direction in ('lent', 'borrowed')),
  person text not null check (char_length(person) between 1 and 80),
  lent_date date not null default current_date,
  expected_return date,
  returned_date date,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint book_loans_dates check (
    (expected_return is null or expected_return >= lent_date) and (returned_date is null or returned_date >= lent_date)
  )
);
-- a copy can only be out on one open loan at a time
create unique index if not exists book_loans_one_open_uq on public.book_loans (copy_id) where returned_date is null;
create index if not exists book_loans_user_idx on public.book_loans (user_id);

-- ───────────── wishlist ─────────────
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- set when the wished-for title is also in your library (e.g. you own it in another edition)
  book_id uuid references public.books (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  author text check (author is null or char_length(author) <= 200),
  desired_edition text check (desired_edition is null or char_length(desired_edition) <= 120),
  preferred_format text check (preferred_format is null or preferred_format in ('physical', 'ebook', 'audiobook')),
  priority smallint not null default 2 check (priority between 1 and 3), -- 1 high, 2 medium, 3 low
  target_price numeric(12, 2) check (target_price is null or target_price >= 0),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  store_url text check (store_url is null or (char_length(store_url) <= 600 and store_url ~* '^https?://')),
  status text not null default 'wanted' check (status in ('wanted', 'ordered', 'purchased')),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wishlist_price_needs_currency check (target_price is null or currency is not null)
);
create index if not exists wishlist_user_idx on public.wishlist_items (user_id);

-- ───────────── updated_at (public.touch_updated_at() is from 0001) ─────────────
do $$
declare t text;
begin
  foreach t in array array['book_locations', 'book_editions', 'book_copies', 'book_loans', 'wishlist_items'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ───────────── row level security ─────────────
-- You only ever see your own rows, and a row can only point at your own books, copies,
-- editions and locations.
drop policy if exists "own locations" on public.book_locations;
create policy "own locations" on public.book_locations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own editions" on public.book_editions;
create policy "own editions" on public.book_editions
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid()));

drop policy if exists "own copies" on public.book_copies;
create policy "own copies" on public.book_copies
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid())
    and (edition_id is null or exists (select 1 from public.book_editions e where e.id = edition_id and e.user_id = auth.uid() and e.book_id = book_copies.book_id))
    and (location_id is null or exists (select 1 from public.book_locations l where l.id = location_id and l.user_id = auth.uid()))
  );

drop policy if exists "own loans" on public.book_loans;
create policy "own loans" on public.book_loans
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.book_copies c where c.id = copy_id and c.user_id = auth.uid()));

drop policy if exists "own wishlist" on public.wishlist_items;
create policy "own wishlist" on public.wishlist_items
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and (book_id is null or exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid())));
