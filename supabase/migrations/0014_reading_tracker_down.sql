-- Undo migration 0014 (Reading Tracker).
-- WARNING: this permanently deletes every logged reading session and every reading goal.
-- Books, shelves, rooms, profiles (including the yearly goal) and everything else are untouched.
-- Kept outside supabase/migrations so `supabase db push` never runs it by accident.

drop table if exists public.reading_sessions;
drop table if exists public.reading_goals;
