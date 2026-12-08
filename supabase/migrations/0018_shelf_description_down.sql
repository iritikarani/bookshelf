-- Undo 0018_shelf_description.sql. This permanently deletes every shelf description.
alter table public.shelves drop column if exists description;
