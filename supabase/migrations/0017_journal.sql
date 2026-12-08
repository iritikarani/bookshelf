-- Journal: private notes (chapter/page, spoiler flag) and extra review details per book.
-- Additive and safe to run more than once; it changes no existing table or row.
-- (Numbered 0017: 0016 is intentionally unused.)
-- To undo: supabase/rollbacks/0017_journal_down.sql (this deletes the notes and review details).
--
-- Privacy: both tables are private. Row level security lets a reader see and change only their
-- own rows, and neither table is read by get_public_shelf() or any other public function, so a
-- public shelf or profile can never expose a note or the extra review details. (The written
-- review, "what I liked", and saved quotes stay on the books row and follow the existing
-- profiles.share_journal switch from migration 0013.)

create table if not exists public.book_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  chapter text check (chapter is null or char_length(chapter) <= 60),
  page integer check (page is null or page between 1 and 100000),
  -- Hidden behind "Show" in the app until you choose to read it.
  spoiler boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists book_notes_user_idx on public.book_notes (user_id, created_at desc);
create index if not exists book_notes_book_idx on public.book_notes (book_id);

-- One row per book: the parts of a review beyond the star rating and the written review.
create table if not exists public.book_review_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  favourite_aspects text check (favourite_aspects is null or char_length(favourite_aspects) <= 1000),
  dislikes text check (dislikes is null or char_length(dislikes) <= 1000),
  recommend text check (recommend is null or recommend in ('yes', 'maybe', 'no')),
  reread text check (reread is null or reread in ('yes', 'maybe', 'no')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, book_id)
);

-- public.touch_updated_at() was created in 0001.
drop trigger if exists book_notes_touch on public.book_notes;
create trigger book_notes_touch before update on public.book_notes
  for each row execute function public.touch_updated_at();
drop trigger if exists book_review_details_touch on public.book_review_details;
create trigger book_review_details_touch before update on public.book_review_details
  for each row execute function public.touch_updated_at();

alter table public.book_notes enable row level security;
alter table public.book_review_details enable row level security;

drop policy if exists "own notes" on public.book_notes;
create policy "own notes" on public.book_notes
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid()));

drop policy if exists "own review details" on public.book_review_details;
create policy "own review details" on public.book_review_details
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid()));
