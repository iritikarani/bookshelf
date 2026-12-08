# SelfShelf redesign: audit and plan

Written at the start of the redesign (Phase 1). It records what exists, how the six destinations map onto it, what the database needs, the order of work and the risks.

## What exists and works

Next.js 15 static export, React 19, Tailwind, Supabase (auth, Postgres, storage) with a localStorage twin behind one `Store` interface (`lib/store`). State lives in `LibraryProvider` (`lib/library.tsx`) with optimistic updates. Navigation is a URL-hash tab (`lib/useTab.ts`).

| Area | Where | State |
|---|---|---|
| Virtual rooms, shelves, drag and drop, 4 poses, 10 aesthetics, room editor, rewards | `ShelfWall`, `RoomScene`, `ArrangeSheet`, `RoomSwitcher`, `lib/room.ts` | Working. Do not touch lightly. |
| Add book, search, covers | `AddBookDialog`, `lib/search.ts`, `lib/covers.ts` | Working (Google Books + Open Library, dedupe, fallback covers). |
| Status, rating, progress (`current_page`), reflections, quotes | `BookDetail`, `BookJournal`, `ReadingProgress` | Working. Quotes are JSON on the `books` row. |
| Journal, quote wall, reading year, wrapped cards | `JournalPage`, `QuoteWall`, `ReadingYear`, `Wrapped` | Working. |
| Public shelves, guest book, Discover shelves | `PublicShelfView`, `Guestbook`, `get_public_shelf()` | Working. Journal fields hidden when `share_journal` is off (0013). |
| Goodreads import | `ImportGoodreads`, `lib/goodreads.ts` | Working. |
| Auth, guest mode, PWA | `LoginPage`, `lib/store/index.ts`, `app/manifest.ts` | Working. |

Not in the codebase yet: reading sessions, goals beyond a yearly number, editions or copies, ownership, formats, language, locations, lending, wishlist, notes and annotations as records, follows, clubs, challenges, notifications, export or backup.

## The six destinations

| Destination | Built on | Status |
|---|---|---|
| My Library | the existing shelf tab (`shelf`), plus Universe overview behind the wordmark | Exists; dashboard redesign is Phase 2 |
| Reading Tracker | new `ReadingTrackerPage` | Phase 1 (this change) |
| My Journal | `JournalPage`, `BookJournal` | Exists; expansion is Phase 5 |
| Discover | `DiscoverPage`, `lib/discover.ts` | Exists; expansion is Phase 6 |
| Community | `PublicShelfView`, guest book | Not started (Phase 7). Not in the nav until it works |
| Collection Manager | nothing yet | Not started (Phase 3). Not in the nav until it works |

The nav lists only pages that exist, so no item is a dead end.

## Database

Existing: `profiles`, `shelves`, `books`, `decor`, `rooms`, `guestbook` (migrations 0001–0013, untouched).

Added so far: `0014_reading_tracker.sql` creates `reading_sessions` and `reading_goals` with row level security, a rollback in `supabase/rollbacks/`. Neither table is read by any public function.

Phase 2 added `0015_smart_shelves.sql` (`smart_shelves`: saved rules only, private, rollback included).

Phase 4 added `0017_journal.sql` (`book_notes`, `book_review_details`; both private by RLS and never read by `get_public_shelf()`, so a public shelf cannot show them). Journal gains a Notes tab (chapter, page, spoiler hiding, search), review details on each thought (what I loved, what didn't work, recommend, reread) and an On this day panel. Written reviews and saved quotes still follow `profiles.share_journal`. Per-entry public/private switches for reviews and quotes were not added: those live on the shared `books` row, so they need a separate design.

Planned, in order: editions, copies, locations, loans, wishlist (Phase 3); notes, book memories and reviews as records (Phase 5); follows, activity, clubs, challenges, notifications, privacy settings (Phase 7). `books` stays the per-user catalogue row; editions and copies hang off it so one title with three editions is one book with three copies.

## Order and why

1. Foundation: tokens, dark theme, nav (done). 2. Tracker (done, see below). Then Library dashboard, Collection Manager (adds format and language, which unlock audiobook and language stats), Journal, Discover, Community (needs moderation design first), Import/Export/Backup.

## Risks

- Nothing in this workspace could run `npm install`, `next build` or a browser. Every change is type-checked only in part and untested in a browser. Run `npm run typecheck && npm run build` first.
- `get_public_shelf()` is rewritten whole in each migration. Any later migration touching it must start from 0013's version or it will silently reopen journal fields.
- The localStorage blob is one JSON document; the new `sessions` and `goals` arrays are added with defaults, so old data loads unchanged.
- Community needs reporting, blocking and rate limits designed with the tables, not added afterwards.

Phase 8 added `0018_shelf_description.sql` (`shelves.description`, up to 200 characters; shown on the shelf and, because `get_public_shelf()` returns every shelf column, on a public shelf; the editor says so). The book page gains an owner-only workspace (`components/BookWorkspace.tsx`): reading history from logged sessions, review details, private notes and related books from the same library. It is not rendered on public shelves or for example books. Not built: room cover images (needs an upload and storage design), a log-session button on the book page (the timer lives with the Tracker), and publisher/ISBN fields (not stored without the Collection Manager).
