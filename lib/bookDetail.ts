/**
 * Book page logic: pure functions, no React or storage. A reading summary is only what the
 * reader's own logged sessions and dates say, and related books only come from the reader's own
 * library (nothing is looked up or invented).
 */
import { authorKey } from "./stats";
import type { Book, ReadingSession } from "./types";

export interface ReadingSummary {
  sessions: number;
  pages: number;
  minutes: number;
  firstDate: string | null;
  lastDate: string | null;
  /** Calendar days from starting to finishing, counting both days. Needs both dates on a finished book. */
  daysToFinish: number | null;
  /** Pages per hour, from sessions that have a duration. Null when no session has one. */
  pagesPerHour: number | null;
  /** Newest first. */
  recent: ReadingSession[];
}

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

export function readingSummary(book: Book, all: ReadingSession[], recentCount = 5): ReadingSummary {
  const mine = all.filter((s) => s.book_id === book.id).sort((a, b) => b.session_date.localeCompare(a.session_date) || b.created_at.localeCompare(a.created_at));
  const timed = mine.filter((s) => s.duration_minutes && s.duration_minutes > 0);
  const timedMinutes = timed.reduce((n, s) => n + (s.duration_minutes ?? 0), 0);
  const timedPages = timed.reduce((n, s) => n + s.pages_read, 0);
  let daysToFinish: number | null = null;
  if (book.status === "read" && book.date_started && book.date_finished) {
    const n = dayNumber(book.date_finished) - dayNumber(book.date_started) + 1;
    daysToFinish = n >= 1 ? n : null;
  }
  return {
    sessions: mine.length,
    pages: mine.reduce((n, s) => n + s.pages_read, 0),
    minutes: mine.reduce((n, s) => n + (s.duration_minutes ?? 0), 0),
    firstDate: mine.length ? mine[mine.length - 1].session_date : null,
    lastDate: mine.length ? mine[0].session_date : null,
    daysToFinish,
    pagesPerHour: timedMinutes > 0 ? Math.round((timedPages / (timedMinutes / 60)) * 10) / 10 : null,
    recent: mine.slice(0, recentCount),
  };
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** Other books in the library by the same author first, then in the same genre. */
export function relatedBooks(book: Book, all: Book[], limit = 8): { book: Book; why: "author" | "genre" }[] {
  const author = authorKey(book.author ?? "");
  const genre = norm(book.genre);
  const others = all.filter((b) => b.id !== book.id);
  const byAuthor = author ? others.filter((b) => authorKey(b.author ?? "") === author) : [];
  const taken = new Set(byAuthor.map((b) => b.id));
  const byGenre = genre ? others.filter((b) => !taken.has(b.id) && norm(b.genre) === genre) : [];
  const title = (a: Book, b: Book) => a.title.localeCompare(b.title);
  return [...byAuthor.sort(title).map((b) => ({ book: b, why: "author" as const })), ...byGenre.sort(title).map((b) => ({ book: b, why: "genre" as const }))].slice(0, limit);
}
