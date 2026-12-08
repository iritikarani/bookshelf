import type { SmartRules, SmartShelf } from "../smartShelves";
import type { CollectionData, CollectionKind, CollectionMap } from "../types";
import type { AuthUser, Book, BookDraft, Decor, DecorKind, GoalMetric, GoalPeriod, GuestNote, Profile, PublicShelf, PublicShelfCard, ReadingGoal, ReadingSession, Room, SessionDraft, Shelf } from "../types";

/** What the reader can change about their profile. */
export type ProfilePatch = Partial<Pick<Profile, "shelf_style" | "is_public" | "room" | "display_name" | "username" | "bio" | "avatar_url" | "reading_goal" | "guestbook_enabled" | "share_journal">>;

export interface LibraryData {
  profile: Profile;
  shelves: Shelf[];
  books: Book[];
  decor: Decor[];
  /** Extra rooms (empty before migration 0011). */
  rooms?: Room[];
  /** Logged reading sessions, newest first (empty before migration 0014). */
  sessions?: ReadingSession[];
  /** Recurring reading goals (empty before migration 0014). */
  goals?: ReadingGoal[];
  /** False when the database hasn't had migration 0014 yet, so the tracker can say so instead of failing. */
  trackerReady?: boolean;
  /** Saved smart shelves (empty before migration 0015). */
  smartShelves?: SmartShelf[];
  /** False when the database hasn't had migration 0015 yet. */
  smartReady?: boolean;
  /** Collection Manager data: editions, copies, locations, loans, wishlist (empty before migration 0016). */
  collection?: CollectionData;
  /** False when the database hasn't had migration 0016 yet. */
  collectionReady?: boolean;
}

export interface PositionUpdate {
  kind: "book" | "decor";
  id: string;
  shelf_id: string;
  position: number;
}

export interface Store {
  mode: "supabase" | "local";
  getUser(): Promise<AuthUser | null>;
  onAuthChange(cb: (user: AuthUser | null) => void): () => void;
  signInWithEmail(email: string, password: string): Promise<void>;
  signUpWithEmail(email: string, password: string, username?: string): Promise<{ needsConfirmation: boolean }>;
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;

  load(user: AuthUser): Promise<LibraryData>;
  insertBook(userId: string, draft: BookDraft, position: number): Promise<Book>;
  /** Add many books at once (imports). */
  insertBooks(userId: string, books: (BookDraft & { position: number })[]): Promise<Book[]>;
  updateBook(id: string, patch: Partial<BookDraft>): Promise<Book>;
  updatePositions(updates: PositionUpdate[]): Promise<void>;
  deleteBook(id: string): Promise<void>;
  insertDecor(userId: string, decor: { shelf_id: string; kind: DecorKind; position: number }): Promise<Decor>;
  deleteDecor(id: string): Promise<void>;
  insertShelf(userId: string, shelf: Pick<Shelf, "name" | "position" | "room_id">): Promise<Shelf>;
  insertRoom(userId: string, room: Pick<Room, "name" | "position" | "shelf_style">): Promise<Room>;
  updateRoom(id: string, patch: Partial<Pick<Room, "name" | "position" | "shelf_style" | "room">>): Promise<void>;
  deleteRoom(id: string): Promise<void>;
  updateShelves(updates: (Pick<Shelf, "id"> & Partial<Pick<Shelf, "name" | "position">>)[]): Promise<void>;
  deleteShelf(id: string): Promise<void>;
  /** Save a reading session. Saving the same client_id twice returns the first row instead of a duplicate. */
  insertSession(userId: string, draft: SessionDraft): Promise<ReadingSession>;
  deleteSession(id: string): Promise<void>;
  /** Create or change the goal for a period and measure. */
  upsertGoal(userId: string, goal: { period: GoalPeriod; metric: GoalMetric; target: number; enabled: boolean }): Promise<ReadingGoal>;
  /** Add a Collection Manager row (a location, edition, copy, loan or wishlist item). Rows are validated before they get here (lib/inventory.ts). */
  insertCollectionRow<K extends CollectionKind>(userId: string, kind: K, row: Partial<CollectionMap[K]>): Promise<CollectionMap[K]>;
  updateCollectionRow<K extends CollectionKind>(kind: K, id: string, patch: Partial<CollectionMap[K]>): Promise<CollectionMap[K]>;
  deleteCollectionRow(kind: CollectionKind, id: string): Promise<void>;
  insertSmartShelf(userId: string, shelf: { name: string; rules: SmartRules; position: number }): Promise<SmartShelf>;
  updateSmartShelf(id: string, patch: { name: string; rules: SmartRules }): Promise<SmartShelf>;
  deleteSmartShelf(id: string): Promise<void>;
  updateProfile(userId: string, patch: ProfilePatch): Promise<Profile>;
  uploadCover(userId: string, blob: Blob, dataUrl: string): Promise<string>;
  getPublicShelf(slug: string): Promise<PublicShelf | null>;
  /** Leave a note in a public shelf's guest book (no account needed). False if it wasn't accepted. */
  signGuestbook(slug: string, note: { name: string; message: string; heart: boolean }): Promise<boolean>;
  listGuestbook(userId: string): Promise<GuestNote[]>;
  deleteGuestNote(id: string): Promise<void>;
  /** Public shelves to discover (never private ones). Empty when unavailable. */
  listPublicShelves(max?: number): Promise<PublicShelfCard[]>;
}
