-- Undo migration 0016 (Collection Manager).
-- WARNING: permanently deletes every copy, edition, location, loan and wishlist item, and the
-- series / series_order / language values saved on books. Titles, shelves, rooms, sessions and
-- everything else stay.
drop table if exists public.book_loans;
drop table if exists public.book_copies;
drop table if exists public.book_editions;
drop table if exists public.book_locations;
drop table if exists public.wishlist_items;
alter table public.books drop column if exists language;
alter table public.books drop column if exists series;
alter table public.books drop column if exists series_order;
