"use client";

import { isAutoShelfName, ordinalShelfName } from "./shelfNames";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { store, type LibraryData, type PositionUpdate } from "./store";
import type { ProfilePatch } from "./store/types";
import { isUsernameAvailable, saveUsername } from "./store/supabase";
import { bookKey } from "./goodreads";
import { DECOR } from "@/components/Decor";
import type { RoomSettings } from "./room";
import type { AuthUser, Book, BookDraft, Decor, DecorKind, GoalMetric, GoalPeriod, Profile, ReadingGoal, ReadingSession, Room, Shelf, ShelfItem, ShelfStyle, BookNote, NoteDraft, ReviewDetails, ReviewDetailsPatch } from "./types";
import { cleanDetails, cleanNote, isEmptyDetails, validateDetails, validateNote } from "./journal";
import { countedSessions, progressPatch, toDraft, validateSession, type SessionInput } from "./tracker";
import { todayISO } from "./date";
import { cleanRules, isEmptyRules, MAX_SMART_SHELVES, type SmartRules, type SmartShelf } from "./smartShelves";

/** A room in the list: the first room (id null, the profile itself) or an extra one. */
export interface RoomEntry {
  id: string | null;
  name: string;
  shelf_style: ShelfStyle;
}

export const FIRST_ROOM_NAME = "My room";
export const MAX_ROOMS = 8;

interface LibraryContextValue {
  user: AuthUser | null;
  authReady: boolean;
  loading: boolean;
  /** The profile, with the look (shelf_style, room) of the room you're in. */
  profile: Profile | null;
  /** The shelves of the room you're in. */
  shelves: Shelf[];
  /** Every shelf in every room. */
  allShelves: Shelf[];
  /** "Study · Top shelf" when there's more than one room, else the shelf's name. */
  shelfLabel(shelf: Shelf): string;
  rooms: RoomEntry[];
  /** null is the first room. */
  activeRoomId: string | null;
  setActiveRoom(id: string | null): void;
  addRoom(name: string, style: ShelfStyle): Promise<boolean>;
  renameRoom(id: string | null, name: string): Promise<void>;
  /** Only rooms without books can be removed (their empty shelves go too). */
  deleteRoom(id: string): Promise<void>;
  books: Book[];
  decor: Decor[];
  /** Books only, per shelf, in shelf order. */
  booksByShelf: Map<string, Book[]>;
  /** Books and decor together, per shelf, in shelf order. */
  itemsByShelf: Map<string, ShelfItem[]>;
  justAddedId: string | null;
  error: string | null;
  clearError(): void;

  addBook(draft: BookDraft): Promise<Book>;
  updateBook(id: string, patch: Partial<BookDraft>, opts?: { skipAutoLog?: boolean }): Promise<void>;
  removeBook(id: string): Promise<void>;
  /** Move a book or decor item to `toIndex` among all items on `toShelfId`. */
  moveItem(id: string, toShelfId: string, toIndex: number): Promise<void>;
  /** Swap an item with its neighbour on the same shelf. */
  nudgeItem(id: string, dir: -1 | 1): Promise<void>;
  /** Move an item to the end of another shelf. */
  sendToShelf(id: string, shelfId: string): Promise<void>;
  /** Put a shelf's books in this order (ids); objects keep their places among them. */
  arrangeShelf(shelfId: string, bookIds: string[]): Promise<void>;
  uploadCover(blob: Blob, dataUrl: string): Promise<string>;

  addDecor(kind: DecorKind, shelfId: string): Promise<void>;
  removeDecor(id: string): Promise<void>;

  /** Resolves to the new shelf, or null if it couldn't be saved. */
  addShelf(name: string): Promise<Shelf | null>;
  renameShelf(id: string, name: string): Promise<void>;
  /** Set or clear a shelf's description. Resolves to a message when it can't be saved, or null when saved. */
  describeShelf(id: string, description: string): Promise<string | null>;
  moveShelf(id: string, dir: -1 | 1): Promise<void>;
  deleteShelf(id: string): Promise<void>;

  /** Pick a room style. Clears the room editor's own choices so the style shows as designed. */
  setShelfStyle(style: ShelfStyle): Promise<void>;
  /** Save the room editor's choices (merged into what's there; undefined clears one). */
  setRoom(patch: Partial<RoomSettings> | null): Promise<void>;
  setPublic(isPublic: boolean): Promise<void>;
  /** Accounts only: choose or change the reader's username. Throws with a readable message. */
  setUsername(username: string): Promise<void>;
  /** Every logged reading session (private), newest first. */
  sessions: ReadingSession[];
  goals: ReadingGoal[];
  /** False until the database has migration 0014 (accounts only). */
  trackerReady: boolean;
  /**
   * Save a session and move the book along with it (page, status, dates; finished only if asked).
   * Resolves to a message for the reader when it can't be saved, or null when saved.
   */
  logSession(input: SessionInput, finished: boolean, clientId: string): Promise<string | null>;
  deleteSession(id: string): Promise<void>;
  /** Saved smart shelves (rules only; built-in ones live in lib/smartShelves.ts). */
  smartShelves: SmartShelf[];
  /** False until the database has migration 0015 (accounts only). */
  smartReady: boolean;
  /** Create (no id) or change a smart shelf. Resolves to a message, or null when saved. */
  saveSmartShelf(input: { id?: string; name: string; rules: SmartRules }): Promise<string | null>;
  deleteSmartShelf(id: string): Promise<void>;
  /** Private notes, newest first (never shown on a public shelf). */
  notes: BookNote[];
  /** Extra review details, one per book (private). */
  reviewDetails: ReviewDetails[];
  /** False until the database has migration 0017 (accounts only). */
  journalReady: boolean;
  /** Create (no id) or change a note. Resolves to a message, or null when saved. */
  saveNote(input: NoteDraft & { id?: string }): Promise<string | null>;
  deleteNote(id: string): Promise<string | null>;
  /** Save a book's review details; saving them all empty removes the row. Resolves to a message, or null when saved. */
  saveReviewDetails(bookId: string, patch: ReviewDetailsPatch): Promise<string | null>;
  /** Set a recurring goal (or switch it off). Resolves to a message, or null when saved. */
  saveGoal(period: GoalPeriod, metric: GoalMetric, target: number, enabled: boolean): Promise<string | null>;
  /** Add many books (an import), dealt across the given shelves, skipping ones already there. */
  importBooks(books: Omit<BookDraft, "shelf_id">[], shelfIds: string[]): Promise<{ added: number; skipped: number }>;
  /** Save profile details (name, bio, picture, goal, guest book…). Resolves to an error message, or null when saved. */
  saveProfile(patch: ProfilePatch): Promise<string | null>;
}

const NO_SESSIONS: ReadingSession[] = [];
/** client_id prefix of sessions the app logged by itself from a page change. */
const AUTO_SESSION_PREFIX = "auto-";
const newClientId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const NO_GOALS: ReadingGoal[] = [];
const NO_SMART: SmartShelf[] = [];
const NO_NOTES: BookNote[] = [];
const NO_DETAILS: ReviewDetails[] = [];

const CACHE_PREFIX = "exlibris:cache:";

function readCache(userId: string): LibraryData | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + userId);
    const d = raw ? (JSON.parse(raw) as LibraryData) : null;
    return d?.profile && Array.isArray(d.shelves) && Array.isArray(d.books) ? { ...d, decor: d.decor ?? [] } : null;
  } catch {
    return null;
  }
}

function writeCache(userId: string, data: LibraryData) {
  try {
    localStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(data));
  } catch {
    /* storage full or blocked: the next visit just loads from the server */
  }
}

/** Picking a new room style resets the look, but keeps how many shelves each bookcase holds. */
/** What survives a change of room style: the bookcase layout and the lighting. */
function keepLayout(room: RoomSettings | null | undefined): RoomSettings | null {
  if (!room) return null;
  const kept: RoomSettings = { title: room.title, perCase: room.perCase, lampTone: room.lampTone, lampLevel: room.lampLevel, time: room.time, weather: room.weather, fairy: room.fairy, seasonal: room.seasonal };
  for (const k of Object.keys(kept) as (keyof RoomSettings)[]) if (kept[k] === undefined) delete kept[k];
  return Object.keys(kept).length ? kept : null;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

const byOrder = (a: { position: number; created_at: string }, b: { position: number; created_at: string }) =>
  a.position - b.position || a.created_at.localeCompare(b.created_at);

export function groupByShelf(shelves: Shelf[], books: Book[]): Map<string, Book[]> {
  const map = new Map<string, Book[]>(shelves.map((s) => [s.id, []]));
  for (const b of books) map.get(b.shelf_id)?.push(b);
  for (const list of map.values()) list.sort(byOrder);
  return map;
}

const DECOR_KINDS = new Set<string>(DECOR.map((d) => d.kind));

export function groupItems(shelves: Shelf[], books: Book[], decor: Decor[]): Map<string, ShelfItem[]> {
  const map = new Map<string, ShelfItem[]>(shelves.map((s) => [s.id, []]));
  for (const b of books) map.get(b.shelf_id)?.push({ type: "book", id: b.id, shelf_id: b.shelf_id, position: b.position, created_at: b.created_at, book: b });
  // Skip objects that were retired (like the old bust).
  for (const d of decor) if (DECOR_KINDS.has(d.kind)) map.get(d.shelf_id)?.push({ type: "decor", id: d.id, shelf_id: d.shelf_id, position: d.position, created_at: d.created_at, decor: d });
  for (const list of map.values()) list.sort(byOrder);
  return map;
}

/** Renumber every shelf's items 0..n; return the new rows and only the rows whose shelf/position changed. */
function renumber(d: LibraryData, grouped: Map<string, ShelfItem[]>) {
  const updates: PositionUpdate[] = [];
  const books: Book[] = [];
  const decor: Decor[] = [];
  for (const [shelfId, list] of grouped) {
    list.forEach((item, position) => {
      const changed = item.shelf_id !== shelfId || item.position !== position;
      if (changed) updates.push({ kind: item.type, id: item.id, shelf_id: shelfId, position });
      if (item.type === "book") books.push({ ...item.book, shelf_id: shelfId, position });
      else decor.push({ ...item.decor, shelf_id: shelfId, position });
    });
  }
  // Keep rows that belong to shelves we don't know about (shouldn't happen, but never drop data).
  const known = new Set(grouped.keys());
  books.push(...d.books.filter((b) => !known.has(b.shelf_id)));
  decor.push(...d.decor.filter((x) => !known.has(x.shelf_id)));
  return { books, decor, updates };
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<LibraryData | null>(null);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef<LibraryData | null>(null);
  dataRef.current = data;
  const userRef = useRef<AuthUser | null>(null);
  userRef.current = user;

  useEffect(() => {
    let cancelled = false;
    store.getUser().then((u) => {
      if (cancelled) return;
      setUser(u);
      setAuthReady(true);
    });
    const unsubscribe = store.onAuthChange((u) => {
      setUser((prev) => (prev?.id === u?.id ? prev : u));
      setAuthReady(true);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const reload = useCallback(async (u: AuthUser) => {
    // Show the shelf as it was last time straight away, then swap in the fresh copy when it arrives.
    const cached = !dataRef.current && store.mode === "supabase" ? readCache(u.id) : null;
    if (cached) setData(cached);
    else setLoading(true);
    try {
      setData(await store.load(u));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your shelves.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) reload(user);
    else setData(null);
  }, [user, reload]);

  // Keep this visit's copy for the next one (accounts only; guest shelves already live in this browser).
  useEffect(() => {
    if (!data || !user || store.mode !== "supabase") return;
    const t = window.setTimeout(() => writeCache(user.id, data), 400);
    return () => window.clearTimeout(t);
  }, [data, user]);

  const fail = (e: unknown, fallback: string) => setError(e instanceof Error ? e.message : fallback);

  /** Apply an optimistic change, persist it, and reload from the server if persisting fails. */
  const run = useCallback(
    async (optimistic: ((d: LibraryData) => LibraryData) | null, persist: () => Promise<void>) => {
      if (optimistic) setData((d) => (d ? optimistic(d) : d));
      try {
        await persist();
      } catch (e) {
        fail(e, "Something went wrong saving that.");
        if (userRef.current) await reload(userRef.current);
        throw e;
      }
    },
    [reload],
  );

  const requireUser = () => {
    if (!userRef.current) throw new Error("Please sign in first.");
    return userRef.current;
  };

  // ── rooms ──
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const activeKey = user ? `exlibris:activeRoom:${user.id}` : null;
  useEffect(() => {
    if (!activeKey) return;
    try {
      setActiveRoomId(localStorage.getItem(activeKey) || null);
    } catch {}
  }, [activeKey]);
  const extraRooms = useMemo(() => [...(data?.rooms ?? [])].sort((a, b) => a.position - b.position), [data?.rooms]);
  // A remembered room that no longer exists falls back to the first room.
  const activeRoom: Room | null = (activeRoomId && extraRooms.find((r) => r.id === activeRoomId)) || null;
  const activeId = activeRoom?.id ?? null;
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeId;
  const setActiveRoom = useCallback(
    (id: string | null) => {
      setActiveRoomId(id);
      try {
        if (activeKey) id ? localStorage.setItem(activeKey, id) : localStorage.removeItem(activeKey);
      } catch {}
    },
    [activeKey],
  );
  const rooms: RoomEntry[] = useMemo(
    () => [
      { id: null, name: data?.profile.room?.title?.trim() || FIRST_ROOM_NAME, shelf_style: data?.profile.shelf_style ?? "pastel" },
      ...extraRooms.map((r) => ({ id: r.id, name: r.name, shelf_style: r.shelf_style })),
    ],
    [data?.profile.room?.title, data?.profile.shelf_style, extraRooms],
  );
  const inRoom = (s: Shelf, id: string | null) => (s.room_id ?? null) === id;

  const allShelves = useMemo(() => [...(data?.shelves ?? [])].sort((a, b) => a.position - b.position), [data?.shelves]);
  const shelves = useMemo(() => allShelves.filter((s) => inRoom(s, activeId)), [allShelves, activeId]);
  const shelfLabel = (s: Shelf) => {
    if (rooms.length < 2) return s.name;
    return `${rooms.find((r) => r.id === (s.room_id ?? null))?.name ?? FIRST_ROOM_NAME} · ${s.name}`;
  };
  const viewProfile = useMemo(
    () => (data?.profile ? (activeRoom ? { ...data.profile, shelf_style: activeRoom.shelf_style, room: activeRoom.room } : data.profile) : null),
    [data?.profile, activeRoom],
  );
  const books = data?.books ?? [];
  const decor = data?.decor ?? [];
  const booksByShelf = useMemo(() => groupByShelf(allShelves, data?.books ?? []), [allShelves, data?.books]);
  const itemsByShelf = useMemo(() => groupItems(allShelves, data?.books ?? [], data?.decor ?? []), [allShelves, data?.books, data?.decor]);

  const itemsNow = () => {
    const d = dataRef.current!;
    return groupItems(d.shelves, d.books, d.decor);
  };

  const addBook = useCallback(async (draft: BookDraft) => {
    const u = requireUser();
    const position = (itemsNow().get(draft.shelf_id) ?? []).length;
    try {
      const book = await store.insertBook(u.id, draft, position);
      setData((d) => (d ? { ...d, books: [...d.books, book] } : d));
      setJustAddedId(book.id);
      window.setTimeout(() => setJustAddedId((id) => (id === book.id ? null : id)), 1500);
      return book;
    } catch (e) {
      fail(e, "Couldn't add that book.");
      throw e;
    }
  }, []);

  const moveItem = useCallback(
    async (id: string, toShelfId: string, toIndex: number) => {
      const d = dataRef.current;
      if (!d) return;
      const grouped = itemsNow();
      let item: ShelfItem | undefined;
      for (const list of grouped.values()) {
        const i = list.findIndex((x) => x.id === id);
        if (i >= 0) [item] = list.splice(i, 1);
      }
      const target = grouped.get(toShelfId);
      if (!item || !target) return;
      target.splice(Math.max(0, Math.min(toIndex, target.length)), 0, item);
      const next = renumber(d, grouped);
      if (!next.updates.length) return;
      await run((cur) => ({ ...cur, books: next.books, decor: next.decor }), () => store.updatePositions(next.updates)).catch(() => {});
    },
    [run],
  );

  const sendToShelf = useCallback(
    async (id: string, shelfId: string) => {
      const count = (itemsNow().get(shelfId) ?? []).filter((x) => x.id !== id).length;
      await moveItem(id, shelfId, count);
    },
    [moveItem],
  );

  const arrangeShelf = useCallback(
    async (shelfId: string, bookIds: string[]) => {
      const d = dataRef.current;
      if (!d) return;
      const grouped = itemsNow();
      const list = grouped.get(shelfId);
      if (!list) return;
      const rank = new Map(bookIds.map((id, i) => [id, i]));
      // Books not named keep their relative order after the named ones.
      const books = list.filter((x) => x.type === "book").sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
      let n = 0;
      grouped.set(
        shelfId,
        list.map((x) => (x.type === "book" ? books[n++] : x)),
      );
      const next = renumber(d, grouped);
      if (!next.updates.length) return;
      await run((cur) => ({ ...cur, books: next.books, decor: next.decor }), () => store.updatePositions(next.updates)).catch(() => {});
    },
    [run],
  );

  const nudgeItem = useCallback(
    async (id: string, dir: -1 | 1) => {
      for (const [shelfId, list] of itemsNow()) {
        const i = list.findIndex((x) => x.id === id);
        if (i < 0) continue;
        const j = i + dir;
        if (j >= 0 && j < list.length) await moveItem(id, shelfId, j);
        return;
      }
    },
    [moveItem],
  );

  // Page edits can arrive faster than React re-renders, so the page we last saved for each book (and
  // the page the data showed when we saved it) is remembered here, and the logging runs one at a time.
  const pageSeen = useRef(new Map<string, { before: number | null; written: number }>());
  const syncQueue = useRef<Promise<void>>(Promise.resolve());

  const updateBook = useCallback(
    async (id: string, patch: Partial<BookDraft>, opts?: { skipAutoLog?: boolean }) => {
      const current = dataRef.current?.books.find((b) => b.id === id);
      if (!current) return;
      const { shelf_id, ...rest } = patch;
      // Finishing a book you were reading moves you to its last page, so the tracker counts the rest
      // of it today. A book marked finished without ever being "Reading" is just being catalogued.
      if (!opts?.skipAutoLog && current.status === "reading" && rest.status === "read" && rest.current_page === undefined && current.pages) {
        rest.current_page = current.pages;
      }
      // The page this book was on just before this change.
      const entry = pageSeen.current.get(id);
      const dataPage = current.current_page ?? null;
      const prevPage = entry && dataPage === entry.before ? entry.written : (dataPage ?? 0);
      if (rest.current_page !== undefined && rest.current_page !== null) pageSeen.current.set(id, { before: dataPage, written: rest.current_page });
      await run(
        (cur) => ({ ...cur, books: cur.books.map((b) => (b.id === id ? { ...b, ...rest } : b)) }),
        async () => {
          if (Object.keys(rest).length) await store.updateBook(id, rest);
        },
      );
      if (shelf_id && shelf_id !== current.shelf_id) await sendToShelf(id, shelf_id);
      if (!opts?.skipAutoLog && current.status === "reading" && rest.current_page !== undefined && rest.current_page !== null) {
        const newPage = rest.current_page;
        syncQueue.current = syncQueue.current.then(() => syncSessionWithPage(id, prevPage, newPage)).catch(() => {});
        await syncQueue.current;
      }
    },
    [run, sendToShelf],
  );

  /**
   * The tracker follows the page you're on, with one automatic row per book per day. The day's row
   * starts where the previous day ended (or where you were when you began that day) and ends at your
   * page now, so it can never double count: moving the page forward extends it, correcting it back
   * down shortens it, and any leftover automatic rows for the day are folded into it.
   */
  const syncSessionWithPage = async (bookId: string, prev: number, newPage: number) => {
    const u = userRef.current;
    const d = dataRef.current;
    if (!u || !d || d.trackerReady === false) return;
    const today = todayISO();
    const mine = (d.sessions ?? []).filter((s) => s.book_id === bookId);
    const todays = mine.filter((s) => s.session_date === today && s.client_id?.startsWith(AUTO_SESSION_PREFIX));
    const handLogged = mine.filter((s) => s.session_date === today && !s.client_id?.startsWith(AUTO_SESSION_PREFIX));
    const earlier = mine.filter((s) => s.session_date < today);
    const anchor = earlier.length ? Math.max(...earlier.map((s) => s.end_page)) : undefined;
    let start = anchor !== undefined && anchor <= prev ? anchor : todays.length ? Math.min(...todays.map((s) => s.start_page)) : prev;
    // Pages you logged by hand today are already counted; start after them.
    const handEnd = Math.max(-1, ...handLogged.map((s) => s.end_page).filter((e) => e <= newPage));
    if (handEnd > start) start = handEnd;
    if (todays.length === 1 && todays[0].start_page === start && todays[0].end_page === newPage) return;
    const setSessions = (fn: (rows: ReadingSession[]) => ReadingSession[]) => {
      if (dataRef.current) dataRef.current = { ...dataRef.current, sessions: fn(dataRef.current.sessions ?? []) };
      setData((cur) => (cur ? { ...cur, sessions: fn(cur.sessions ?? []) } : cur));
    };
    try {
      for (const s of todays) {
        await store.deleteSession(s.id);
        setSessions((rows) => rows.filter((x) => x.id !== s.id));
      }
      if (newPage > start) {
        const row = await store.insertSession(u.id, {
          book_id: bookId,
          session_date: today,
          start_page: start,
          end_page: newPage,
          duration_minutes: null,
          note: null,
          client_id: `${AUTO_SESSION_PREFIX}${newClientId()}`,
        });
        setSessions((rows) => [row, ...rows.filter((x) => x.id !== row.id)]);
      }
    } catch {
      // The page itself is saved; a missed automatic session must never block that.
    }
  };

  const removeBook = useCallback(
    async (id: string) => {
      const d = dataRef.current;
      if (!d) return;
      const without = { ...d, books: d.books.filter((b) => b.id !== id) };
      const next = renumber(without, groupItems(without.shelves, without.books, without.decor));
      await run(
        (cur) => ({ ...cur, books: next.books, decor: next.decor, sessions: (cur.sessions ?? []).filter((s) => s.book_id !== id), notes: (cur.notes ?? []).filter((n) => n.book_id !== id), reviewDetails: (cur.reviewDetails ?? []).filter((r) => r.book_id !== id) }),
        async () => {
          await store.deleteBook(id);
          if (next.updates.length) await store.updatePositions(next.updates);
        },
      );
    },
    [run],
  );

  const uploadCover = useCallback(async (blob: Blob, dataUrl: string) => store.uploadCover(requireUser().id, blob, dataUrl), []);

  const addDecor = useCallback(async (kind: DecorKind, shelfId: string) => {
    const u = requireUser();
    const position = (itemsNow().get(shelfId) ?? []).length;
    try {
      const row = await store.insertDecor(u.id, { shelf_id: shelfId, kind, position });
      setData((d) => (d ? { ...d, decor: [...d.decor, row] } : d));
      setJustAddedId(row.id);
      window.setTimeout(() => setJustAddedId((x) => (x === row.id ? null : x)), 1500);
    } catch (e) {
      fail(e, "Couldn't place that.");
    }
  }, []);

  const removeDecor = useCallback(
    async (id: string) => {
      const d = dataRef.current;
      if (!d) return;
      const without = { ...d, decor: d.decor.filter((x) => x.id !== id) };
      const next = renumber(without, groupItems(without.shelves, without.books, without.decor));
      await run(
        (cur) => ({ ...cur, books: next.books, decor: next.decor }),
        async () => {
          await store.deleteDecor(id);
          if (next.updates.length) await store.updatePositions(next.updates);
        },
      ).catch(() => {});
    },
    [run],
  );

  const addShelf = useCallback(async (name: string) => {
    const u = requireUser();
    const position = Math.max(-1, ...(dataRef.current?.shelves ?? []).map((s) => s.position)) + 1;
    try {
      const shelf = await store.insertShelf(u.id, { name, position, room_id: activeRef.current });
      setData((d) => (d ? { ...d, shelves: [...d.shelves, shelf] } : d));
      // Callers may add a book to it straight away, before React re-renders.
      if (dataRef.current) dataRef.current = { ...dataRef.current, shelves: [...dataRef.current.shelves, shelf] };

      // Renumber the shelves in this room that the reader hasn't named: First shelf, Second shelf…
      const renamed = (dataRef.current?.shelves ?? [])
        .filter((s) => (s.room_id ?? null) === (shelf.room_id ?? null))
        .sort((a, b) => a.position - b.position)
        .flatMap((s, i) => (isAutoShelfName(s.name) && s.name !== ordinalShelfName(i + 1) ? [{ id: s.id, name: ordinalShelfName(i + 1) }] : []));
      if (renamed.length) {
        const apply = (rows: Shelf[]) => rows.map((s) => ({ ...s, name: renamed.find((r) => r.id === s.id)?.name ?? s.name }));
        await store.updateShelves(renamed);
        setData((d) => (d ? { ...d, shelves: apply(d.shelves) } : d));
        if (dataRef.current) dataRef.current = { ...dataRef.current, shelves: apply(dataRef.current.shelves) };
      }
      return { ...shelf, name: renamed.find((r) => r.id === shelf.id)?.name ?? shelf.name };
    } catch (e) {
      fail(e, "Couldn't add that shelf.");
      return null;
    }
  }, []);

  const renameShelf = useCallback(
    async (id: string, name: string) => {
      await run(
        (cur) => ({ ...cur, shelves: cur.shelves.map((s) => (s.id === id ? { ...s, name } : s)) }),
        () => store.updateShelves([{ id, name }]),
      ).catch(() => {});
    },
    [run],
  );

  const describeShelf = useCallback(async (id: string, description: string): Promise<string | null> => {
    const text = description.trim();
    if (text.length > 200) return "Keep the description under 200 characters.";
    if (!dataRef.current?.shelves.some((s) => s.id === id)) return "That shelf no longer exists.";
    try {
      await store.updateShelves([{ id, description: text || null }]);
      setData((cur) => (cur ? { ...cur, shelves: cur.shelves.map((s) => (s.id === id ? { ...s, description: text || null } : s)) } : cur));
      return null;
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      return /description|column|schema cache/i.test(m) ? "Shelf descriptions need one Supabase step first (migration 0018)." : m || "Couldn’t save that description.";
    }
  }, []);

  const moveShelf = useCallback(
    async (id: string, dir: -1 | 1) => {
      const d = dataRef.current;
      if (!d) return;
      const sorted = [...d.shelves].sort((a, b) => a.position - b.position);
      // Swap with the neighbouring shelf in the same room.
      const room = sorted.find((s) => s.id === id)?.room_id ?? null;
      const mine = sorted.filter((s) => (s.room_id ?? null) === room);
      const i = mine.findIndex((s) => s.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= mine.length) return;
      const [a, b] = [sorted.indexOf(mine[i]), sorted.indexOf(mine[j])];
      [sorted[a], sorted[b]] = [sorted[b], sorted[a]];
      const renumbered = sorted.map((s, position) => ({ ...s, position }));
      const changed = renumbered.filter((s) => d.shelves.find((o) => o.id === s.id)?.position !== s.position);
      await run(
        (cur) => ({ ...cur, shelves: renumbered }),
        () => store.updateShelves(changed.map(({ id, position }) => ({ id, position }))),
      ).catch(() => {});
    },
    [run],
  );

  const deleteShelf = useCallback(
    async (id: string) => {
      const d = dataRef.current;
      if (!d) return;
      if (d.books.some((b) => b.shelf_id === id)) {
        setError("Only shelves without books can be deleted. Move its books first.");
        return;
      }
      await run(
        (cur) => ({ ...cur, shelves: cur.shelves.filter((s) => s.id !== id), decor: cur.decor.filter((x) => x.shelf_id !== id) }),
        () => store.deleteShelf(id),
      ).catch(() => {});
    },
    [run],
  );

  /** Change the look of an extra room (the first room's look lives on the profile). */
  const updateRoomRow = useCallback(
    async (id: string, patch: Partial<Pick<Room, "name" | "shelf_style" | "room">>) => {
      if (dataRef.current) dataRef.current = { ...dataRef.current, rooms: (dataRef.current.rooms ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)) };
      await run(
        (cur) => ({ ...cur, rooms: (cur.rooms ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)) }),
        () => store.updateRoom(id, patch),
      ).catch(() => {});
    },
    [run],
  );

  const setShelfStyle = useCallback(
    async (shelf_style: ShelfStyle) => {
      const u = requireUser();
      const roomId = activeRef.current;
      if (roomId) {
        const before = dataRef.current?.rooms?.find((r) => r.id === roomId)?.room;
        return updateRoomRow(roomId, { shelf_style, room: keepLayout(before) });
      }
      const before = dataRef.current?.profile.room;
      const room = keepLayout(before);
      if (dataRef.current) dataRef.current = { ...dataRef.current, profile: { ...dataRef.current.profile, shelf_style, room } };
      await run(
        (cur) => ({ ...cur, profile: { ...cur.profile, shelf_style, room } }),
        async () => {
          // Only touch `room` when there is something to reset (works before migration 0008 too).
          await store.updateProfile(u.id, before ? { shelf_style, room } : { shelf_style });
        },
      ).catch(() => {});
    },
    [run],
  );

  const setRoom = useCallback(
    async (patch: Partial<RoomSettings> | null) => {
      const u = requireUser();
      const next = (cur: RoomSettings | null | undefined): RoomSettings | null => {
        if (patch === null) return null;
        const merged: RoomSettings = { ...(cur ?? {}), ...patch };
        for (const k of Object.keys(merged) as (keyof RoomSettings)[]) if (merged[k] === undefined) delete merged[k];
        return merged;
      };
      const roomId = activeRef.current;
      if (roomId) return updateRoomRow(roomId, { room: next(dataRef.current?.rooms?.find((r) => r.id === roomId)?.room) });
      const room = next(dataRef.current?.profile.room);
      // Several quick picks in a row each build on the last, before React re-renders.
      if (dataRef.current) dataRef.current = { ...dataRef.current, profile: { ...dataRef.current.profile, room } };
      await run(
        (cur) => ({ ...cur, profile: { ...cur.profile, room } }),
        async () => {
          await store.updateProfile(u.id, { room });
        },
      ).catch(() => {});
    },
    [run, updateRoomRow],
  );

  const addRoom = useCallback(
    async (name: string, style: ShelfStyle) => {
      const u = requireUser();
      const d = dataRef.current;
      if (!d) return false;
      try {
        const position = Math.max(0, ...(d.rooms ?? []).map((r) => r.position + 1));
        const room = await store.insertRoom(u.id, { name: name.trim().slice(0, 40) || "New room", position, shelf_style: style });
        const start = Math.max(-1, ...d.shelves.map((s) => s.position)) + 1;
        const made: Shelf[] = [];
        for (const [i, shelfName] of ["Top shelf", "Middle shelf", "Bottom shelf"].entries()) {
          made.push(await store.insertShelf(u.id, { name: shelfName, position: start + i, room_id: room.id }));
        }
        setData((cur) => (cur ? { ...cur, rooms: [...(cur.rooms ?? []), room], shelves: [...cur.shelves, ...made] } : cur));
        setActiveRoom(room.id);
        return true;
      } catch (e) {
        fail(e, "Couldn't make that room.");
        return false;
      }
    },
    [setActiveRoom],
  );

  const renameRoom = useCallback(
    async (id: string | null, name: string) => {
      const clean = name.trim().slice(0, 40);
      if (!clean) return;
      if (id) return updateRoomRow(id, { name: clean });
      const u = requireUser();
      const room: RoomSettings = { ...(dataRef.current?.profile.room ?? {}), title: clean };
      await run(
        (cur) => ({ ...cur, profile: { ...cur.profile, room } }),
        () => store.updateProfile(u.id, { room }).then(() => {}),
      ).catch(() => {});
    },
    [run, updateRoomRow],
  );

  const deleteRoom = useCallback(
    async (id: string) => {
      const d = dataRef.current;
      if (!d) return;
      const gone = new Set(d.shelves.filter((s) => s.room_id === id).map((s) => s.id));
      if (d.books.some((b) => gone.has(b.shelf_id))) {
        setError("Only rooms without books can be removed. Move its books to another room first.");
        return;
      }
      if (activeRef.current === id) setActiveRoom(null);
      await run(
        (cur) => ({
          ...cur,
          rooms: (cur.rooms ?? []).filter((r) => r.id !== id),
          shelves: cur.shelves.filter((s) => !gone.has(s.id)),
          decor: cur.decor.filter((x) => !gone.has(x.shelf_id)),
        }),
        () => store.deleteRoom(id),
      ).catch(() => {});
    },
    [run, setActiveRoom],
  );

  const setPublic = useCallback(
    async (is_public: boolean) => {
      const u = requireUser();
      await run(
        (cur) => ({ ...cur, profile: { ...cur.profile, is_public } }),
        async () => {
          await store.updateProfile(u.id, { is_public });
        },
      ).catch(() => {});
    },
    [run],
  );

  const setUsername = useCallback(async (username: string) => {
    const u = requireUser();
    await saveUsername(u.id, username);
    setData((d) => (d ? { ...d, profile: { ...d.profile, username, display_name: username } } : d));
  }, []);

  const importBooks = useCallback(async (incoming: Omit<BookDraft, "shelf_id">[], shelfIds: string[]) => {
    const u = requireUser();
    const d = dataRef.current;
    const shelves = (d?.shelves ?? []).filter((s) => shelfIds.includes(s.id)).sort((a, b) => a.position - b.position);
    if (!d || !shelves.length) throw new Error("Add a shelf first.");
    const have = new Set(d.books.map((b) => bookKey(b.title, b.author)));
    const fresh: Omit<BookDraft, "shelf_id">[] = [];
    for (const b of incoming) {
      const k = bookKey(b.title, b.author);
      if (have.has(k)) continue;
      have.add(k);
      fresh.push(b);
    }
    // Deal books out like cards so no single shelf gets all of them.
    const grouped = groupItems(d.shelves, d.books, d.decor);
    const next = new Map(shelves.map((s) => [s.id, (grouped.get(s.id) ?? []).length]));
    const rows = fresh.map((b, i) => {
      const shelf = shelves[i % shelves.length];
      const position = next.get(shelf.id)!;
      next.set(shelf.id, position + 1);
      return { ...b, shelf_id: shelf.id, position };
    });
    if (rows.length) {
      try {
        const saved = await store.insertBooks(u.id, rows);
        setData((cur) => (cur ? { ...cur, books: [...cur.books, ...saved] } : cur));
      } catch (e) {
        fail(e, "Couldn’t import those books.");
        throw e;
      }
    }
    return { added: rows.length, skipped: incoming.length - rows.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveProfile = useCallback(
    async (patch: ProfilePatch): Promise<string | null> => {
      const u = userRef.current;
      const current = dataRef.current?.profile;
      if (!u || !current) return "Please sign in first.";
      const clean: ProfilePatch = { ...patch };
      if (clean.username !== undefined && clean.username !== current.username) {
        const name = (clean.username ?? "").trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9_.]{2,19}$/.test(name)) return "Usernames are 3–20 letters, numbers, “_” or “.”.";
        if (store.mode === "supabase" && !(await isUsernameAvailable(name).catch(() => false))) return `@${name} is taken. Try another.`;
        clean.username = name;
      } else delete clean.username;
      try {
        await run(
          (cur) => ({ ...cur, profile: { ...cur.profile, ...clean } }),
          async () => {
            await store.updateProfile(u.id, clean);
          },
        );
        return null;
      } catch {
        return "Couldn’t save your profile. Check your connection and try again.";
      }
    },
    [run],
  );

  const logSession = useCallback(
    async (input: SessionInput, finished: boolean, clientId: string): Promise<string | null> => {
      const u = userRef.current;
      const d = dataRef.current;
      if (!u || !d) return "Please sign in first.";
      if (d.trackerReady === false) return "The reading tracker needs one Supabase step first (migration 0014).";
      const book = d.books.find((b) => b.id === input.book_id);
      const problem = validateSession(input, book, d.sessions ?? [], todayISO());
      if (problem || !book) return problem ?? "Choose the book you read.";
      const draft = toDraft(input, clientId);
      try {
        const row = await store.insertSession(u.id, draft);
        setData((cur) => (cur ? { ...cur, sessions: [row, ...(cur.sessions ?? []).filter((s) => s.id !== row.id)] } : cur));
      } catch (e) {
        return e instanceof Error ? e.message : "Couldn’t save that session.";
      }
      // The same save moves the book: no second place to update.
      const patch = progressPatch(book, draft, finished);
      if (Object.keys(patch).length) {
        try {
          await updateBook(book.id, patch, { skipAutoLog: true });
        } catch {
          return "Your session is saved, but the book’s page couldn’t be updated. Try again from the book.";
        }
      }
      return null;
    },
    [updateBook],
  );

  const deleteSession = useCallback(
    async (id: string) => {
      await run(
        (cur) => ({ ...cur, sessions: (cur.sessions ?? []).filter((s) => s.id !== id) }),
        async () => {
          await store.deleteSession(id);
        },
      );
    },
    [run],
  );

  const saveGoal = useCallback(async (period: GoalPeriod, metric: GoalMetric, target: number, enabled: boolean): Promise<string | null> => {
    const u = userRef.current;
    if (!u) return "Please sign in first.";
    if (dataRef.current?.trackerReady === false) return "Reading goals need one Supabase step first (migration 0014).";
    if (!Number.isInteger(target) || target < 1 || target > 100000) return "A goal needs a whole number from 1 up.";
    try {
      const row = await store.upsertGoal(u.id, { period, metric, target, enabled });
      setData((cur) => (cur ? { ...cur, goals: [...(cur.goals ?? []).filter((g) => g.id !== row.id), row] } : cur));
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Couldn’t save that goal.";
    }
  }, []);

  const saveSmartShelf = useCallback(async (input: { id?: string; name: string; rules: SmartRules }): Promise<string | null> => {
    const u = userRef.current;
    const d = dataRef.current;
    if (!u || !d) return "Please sign in first.";
    if (d.smartReady === false) return "Smart shelves need one Supabase step first (migration 0015).";
    const name = input.name.trim().slice(0, 60);
    const rules = cleanRules(input.rules);
    if (!name) return "Give the shelf a name.";
    if (isEmptyRules(rules)) return "Choose at least one rule, or the shelf would be empty.";
    const mine = d.smartShelves ?? [];
    if (!input.id && mine.length >= MAX_SMART_SHELVES) return `You can keep up to ${MAX_SMART_SHELVES} smart shelves. Delete one to add another.`;
    if (mine.some((s) => s.id !== input.id && s.name.toLowerCase() === name.toLowerCase())) return "You already have a smart shelf with that name.";
    try {
      const row = input.id ? await store.updateSmartShelf(input.id, { name, rules }) : await store.insertSmartShelf(u.id, { name, rules, position: mine.length });
      setData((cur) => (cur ? { ...cur, smartShelves: [...(cur.smartShelves ?? []).filter((s) => s.id !== row.id), row].sort((a, b) => a.position - b.position) } : cur));
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Couldn’t save that shelf.";
    }
  }, []);

  const deleteSmartShelf = useCallback(
    async (id: string) => {
      await run(
        (cur) => ({ ...cur, smartShelves: (cur.smartShelves ?? []).filter((s) => s.id !== id) }),
        async () => {
          await store.deleteSmartShelf(id);
        },
      );
    },
    [run],
  );

  const saveNote = useCallback(async (input: NoteDraft & { id?: string }): Promise<string | null> => {
    const u = userRef.current;
    const d = dataRef.current;
    if (!u || !d) return "Please sign in first.";
    if (d.journalReady === false) return "The journal’s notes need one Supabase step first (migration 0017).";
    const draft = cleanNote(input);
    const problem = validateNote(draft, d.books);
    if (problem) return problem;
    try {
      const row = input.id ? await store.updateNote(input.id, draft) : await store.insertNote(u.id, draft);
      setData((cur) => (cur ? { ...cur, notes: [row, ...(cur.notes ?? []).filter((n) => n.id !== row.id)].sort((a, b) => b.created_at.localeCompare(a.created_at)) } : cur));
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Couldn’t save that note.";
    }
  }, []);

  const deleteNote = useCallback(async (id: string): Promise<string | null> => {
    try {
      await store.deleteNote(id);
      setData((cur) => (cur ? { ...cur, notes: (cur.notes ?? []).filter((n) => n.id !== id) } : cur));
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Couldn’t delete that note.";
    }
  }, []);

  const saveReviewDetails = useCallback(async (bookId: string, input: ReviewDetailsPatch): Promise<string | null> => {
    const u = userRef.current;
    const d = dataRef.current;
    if (!u || !d) return "Please sign in first.";
    if (d.journalReady === false) return "The journal’s notes need one Supabase step first (migration 0017).";
    if (!d.books.some((b) => b.id === bookId)) return "That book isn’t in your library.";
    const problem = validateDetails(input);
    if (problem) return problem;
    const patch = cleanDetails(input);
    try {
      const have = (d.reviewDetails ?? []).find((r) => r.book_id === bookId);
      if (isEmptyDetails(patch)) {
        if (have) {
          await store.deleteReviewDetails(have.id);
          setData((cur) => (cur ? { ...cur, reviewDetails: (cur.reviewDetails ?? []).filter((r) => r.id !== have.id) } : cur));
        }
        return null;
      }
      const row = await store.upsertReviewDetails(u.id, bookId, patch);
      setData((cur) => (cur ? { ...cur, reviewDetails: [...(cur.reviewDetails ?? []).filter((r) => r.book_id !== bookId), row] } : cur));
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Couldn’t save the review details.";
    }
  }, []);

  // What the screens show and total: overlapping pages are counted once.
  const sessions = useMemo(() => countedSessions(data?.sessions ?? NO_SESSIONS, data?.books ?? []), [data?.sessions, data?.books]);

  const value: LibraryContextValue = {
    user,
    authReady,
    loading: loading || (Boolean(user) && !data),
    profile: viewProfile,
    shelves,
    allShelves,
    shelfLabel,
    rooms,
    activeRoomId: activeId,
    setActiveRoom,
    addRoom,
    renameRoom,
    deleteRoom,
    books,
    decor,
    booksByShelf,
    itemsByShelf,
    justAddedId,
    error,
    clearError: () => setError(null),
    addBook,
    updateBook,
    removeBook,
    moveItem,
    nudgeItem,
    sendToShelf,
    arrangeShelf,
    uploadCover,
    addDecor,
    removeDecor,
    addShelf,
    renameShelf,
    describeShelf,
    moveShelf,
    deleteShelf,
    setShelfStyle,
    setRoom,
    setPublic,
    setUsername,
    saveProfile,
    importBooks,
    sessions,
    goals: data?.goals ?? NO_GOALS,
    trackerReady: data?.trackerReady !== false,
    logSession,
    deleteSession,
    saveGoal,
    smartShelves: data?.smartShelves ?? NO_SMART,
    smartReady: data?.smartReady !== false,
    saveSmartShelf,
    deleteSmartShelf,
    notes: data?.notes ?? NO_NOTES,
    reviewDetails: data?.reviewDetails ?? NO_DETAILS,
    journalReady: data?.journalReady !== false,
    saveNote,
    deleteNote,
    saveReviewDetails,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside <LibraryProvider>");
  return ctx;
}
