-- Shelf descriptions: an optional short line under a shelf's name ("Comfort reads", "Borrowed from Dad").
-- Additive and safe to run more than once; existing shelves keep working with no description.
-- To undo: supabase/rollbacks/0018_shelf_description_down.sql (this deletes the descriptions).
--
-- Visibility: a description is part of the shelf, so it is shown on your public shelf when you share
-- it (get_public_shelf already returns every shelf column except user_id). The app says so where
-- you write it.
alter table public.shelves
  add column if not exists description text check (description is null or char_length(description) <= 200);
