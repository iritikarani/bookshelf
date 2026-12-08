-- Undo migration 0015. Deletes every saved smart shelf (the rules only). Books are untouched.
drop table if exists public.smart_shelves;
