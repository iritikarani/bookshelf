-- Undo 0017_journal.sql. This permanently deletes every note and the extra review details.
drop table if exists public.book_notes;
drop table if exists public.book_review_details;
