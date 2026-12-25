import type { RoomSettings } from "./room";

export type ShelfStyle =
  | "pastel"
  | "modern"
  | "scandi"
  | "japandi"
  | "academia"
  | "cottage"
  | "midcentury"
  | "coastal"
  | "boho"
  | "industrial"
  // reading rewards
  | "starlit"
  | "gilded";

/** Where a book is in your reading life. Shown as a ribbon mark on the shelf. */
/** "read" is Finished; "dnf" is Did not finish. */
export type ReadStatus = "read" | "reading" | "to_read" | "dnf";

/** How a book sits on the shelf: standing spine-out, leaning on its neighbour, lying flat in a pile, or cover facing out. */
export type BookDisplay = "spine" | "lean" | "stack" | "cover";

export type DecorKind =
  | "plant"
  | "succulent"
  | "pampas"
  | "candles"
  | "frame"
  | "globe"
  | "calendar"
  | "tableclock"
  | "camera"
  | "stack"
  | "chai"
  | "glasses"
  | "hourglass"
  | "diya"
  | "typewriter"
  | "cat"
  | "quill"
  | "fairyjar"
  | "teddy"
  | "snowglobe"
  | "recordplayer"
  | "fishbowl"
  // reading rewards
  | "cactus"
  | "monstera"
  | "brasslamp"
  | "goldenbook";

export interface Decor {
  id: string;
  user_id: string;
  shelf_id: string;
  kind: DecorKind;
  position: number;
  created_at: string;
}

export interface Shelf {
  id: string;
  user_id: string;
  name: string;
  position: number;
  /** The room it stands in; empty for the first room (the profile's own). */
  room_id?: string | null;
  /** A short line under the shelf's name (migration 0018). Shown on a public shelf too. */
  description?: string | null;
}

/** An extra room, with its own shelves and look. The first room is the profile itself. */
export interface Room {
  id: string;
  user_id: string;
  name: string;
  position: number;
  shelf_style: ShelfStyle;
  room: RoomSettings | null;
  created_at: string;
}

export interface Book {
  id: string;
  user_id: string;
  shelf_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  uploaded_cover: string | null;
  cover_color: string | null;
  display: BookDisplay;
  status: ReadStatus;
  favourite: boolean;
  year_published: number | null;
  pages: number | null;
  /** Reading now: the page the reader is on. */
  current_page?: number | null;
  genre: string | null;
  short_description: string | null;
  position: number;
  rating: number;
  what_i_liked: string | null;
  favourite_line: string | null;
  date_finished: string | null; // YYYY-MM-DD
  /** When you started reading it (YYYY-MM-DD). */
  date_started?: string | null;
  /** Your own tags, e.g. "comfort read", "book club". */
  tags?: string[];
  /** Lines saved from the book, each with an optional page and note. */
  quotes?: Quote[];
  created_at: string;
  updated_at: string;
}

export interface Quote {
  id: string;
  text: string;
  page?: number | null;
  note?: string | null;
  /** What kind of memory this is (lib/quotes.ts). Missing on older entries, which are quotes. */
  kind?: MemoryKind | null;
  /** Shown on your profile among the memories you treasure. */
  pinned?: boolean;
  created_at: string;
}

/** A line from the book, or something of your own that the book left you with. */
export type MemoryKind = "quote" | "passage" | "reflection" | "character" | "scene" | "lesson" | "memory";

export type BookDraft = Omit<Book, "id" | "user_id" | "position" | "created_at" | "updated_at">;

export interface Profile {
  id: string;
  display_name: string | null;
  /** Chosen at sign-up (or on first visit after Google sign-in). Null in browser-only mode. */
  username?: string | null;
  shelf_style: ShelfStyle;
  /** Room editor choices layered on the room style (wall, floor, shelves…). */
  room?: RoomSettings | null;
  is_public: boolean;
  public_slug: string;
  bio?: string | null;
  avatar_url?: string | null;
  /** Books to finish this year. */
  reading_goal?: number | null;
  /** Visitors may sign the guest book (on by default). */
  guestbook_enabled?: boolean;
  /** Visitors see what you wrote about books and your saved quotes (on by default; migration 0013). */
  share_journal?: boolean;
}

/** One sitting with a book. Private: never part of a public shelf. */
export interface ReadingSession {
  id: string;
  user_id: string;
  book_id: string;
  /** The day it happened (YYYY-MM-DD). */
  session_date: string;
  start_page: number;
  end_page: number;
  /** end_page − start_page (computed by the database; computed the same way in browser-only mode). */
  pages_read: number;
  /** Minutes, when known. Manual sessions may leave it empty. */
  duration_minutes: number | null;
  note: string | null;
  /** Made once per form so a double tap can't save the same session twice. */
  client_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type SessionDraft = Pick<ReadingSession, "book_id" | "session_date" | "start_page" | "end_page" | "duration_minutes" | "note" | "client_id">;

export type GoalPeriod = "day" | "week" | "month";
export type GoalMetric = "books" | "pages" | "minutes";

/** A recurring reading target. The yearly book goal lives on the profile (reading_goal). */
export interface ReadingGoal {
  id: string;
  user_id: string;
  period: GoalPeriod;
  metric: GoalMetric;
  target: number;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

/** A public shelf as listed on Discover. */
export interface PublicShelfCard {
  display_name: string | null;
  username: string | null;
  slug: string;
  avatar_url: string | null;
  shelf_style: ShelfStyle;
  book_count: number;
  books: Pick<Book, "title" | "author" | "cover_url" | "cover_color">[];
}

export interface PublicShelf {
  profile: {
    display_name: string | null;
    username?: string | null;
    bio?: string | null;
    avatar_url?: string | null;
    guestbook_enabled?: boolean;
    share_journal?: boolean;
    shelf_style: ShelfStyle;
    room?: RoomSettings | null;
  };
  rooms?: Room[];
  shelves: Shelf[];
  books: Book[];
  decor: Decor[];
}

/** A note (or just a heart) left in a public shelf's guest book. Only the owner sees these. */
export interface GuestNote {
  id: string;
  owner_id: string;
  name: string;
  message: string;
  heart: boolean;
  created_at: string;
}

export interface AuthUser {
  id: string;
  email: string | null;
}

/** Anything that takes up a spot on a shelf. Books and decor share one ordering per shelf. */
export type ShelfItem =
  | { type: "book"; id: string; shelf_id: string; position: number; created_at: string; book: Book }
  | { type: "decor"; id: string; shelf_id: string; position: number; created_at: string; decor: Decor };

// ───────────── Journal (migration 0017) ─────────────

/** A private note about a book. Never part of a public shelf. */
export interface BookNote {
  id: string;
  user_id: string;
  book_id: string;
  body: string;
  chapter: string | null;
  page: number | null;
  /** Hidden until you choose to show it. */
  spoiler: boolean;
  created_at: string;
  updated_at: string;
}
export type NoteDraft = Pick<BookNote, "book_id" | "body" | "chapter" | "page" | "spoiler">;

export type Verdict = "yes" | "maybe" | "no";

/** The parts of a review beyond the stars and the written review. Private. */
export interface ReviewDetails {
  id: string;
  user_id: string;
  book_id: string;
  favourite_aspects: string | null;
  dislikes: string | null;
  recommend: Verdict | null;
  reread: Verdict | null;
  created_at: string;
  updated_at: string;
}
export type ReviewDetailsPatch = Pick<ReviewDetails, "favourite_aspects" | "dislikes" | "recommend" | "reread">;
