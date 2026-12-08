/**
 * Journal logic: pure functions, no React or storage. Notes and review details are private by
 * design: nothing here reads them into anything shared, and "On this day" only ever lists the
 * reader's own things for the reader.
 */
import { isISODate } from "./tracker";
import type { Book, BookNote, NoteDraft, ReadingSession, ReviewDetails, ReviewDetailsPatch, Verdict } from "./types";

export const NOTE_MAX = 4000;
export const VERDICTS: readonly Verdict[] = ["yes", "maybe", "no"];
export const RECOMMEND_LABEL: Record<Verdict, string> = { yes: "I’d recommend it", maybe: "Depends on the reader", no: "I wouldn’t recommend it" };
export const REREAD_LABEL: Record<Verdict, string> = { yes: "I’d read it again", maybe: "Maybe one day", no: "Once was enough" };

const clean = (s: string | null | undefined) => (s ?? "").trim();

export function validateNote(d: NoteDraft, books: Book[]): string | null {
  if (!books.some((b) => b.id === d.book_id)) return "Choose which book this note is about.";
  const body = clean(d.body);
  if (!body) return "Write something in the note first.";
  if (body.length > NOTE_MAX) return `Keep the note under ${NOTE_MAX.toLocaleString()} characters.`;
  if (clean(d.chapter).length > 60) return "Keep the chapter under 60 characters.";
  if (d.page != null) {
    if (!Number.isInteger(d.page) || d.page < 1 || d.page > 100000) return "The page has to be a whole number from 1 up.";
    const book = books.find((b) => b.id === d.book_id);
    if (book?.pages && d.page > book.pages) return `This book has ${book.pages} pages.`;
  }
  return null;
}

/** What gets saved: trimmed, with empty chapter as null. */
export function cleanNote(d: NoteDraft): NoteDraft {
  return { book_id: d.book_id, body: clean(d.body), chapter: clean(d.chapter) || null, page: d.page ?? null, spoiler: Boolean(d.spoiler) };
}

export function validateDetails(p: ReviewDetailsPatch): string | null {
  if (clean(p.favourite_aspects).length > 1000 || clean(p.dislikes).length > 1000) return "Keep each of these under 1,000 characters.";
  if (p.recommend && !VERDICTS.includes(p.recommend)) return "Choose an answer from the list.";
  if (p.reread && !VERDICTS.includes(p.reread)) return "Choose an answer from the list.";
  return null;
}

export function cleanDetails(p: ReviewDetailsPatch): ReviewDetailsPatch {
  return { favourite_aspects: clean(p.favourite_aspects) || null, dislikes: clean(p.dislikes) || null, recommend: p.recommend ?? null, reread: p.reread ?? null };
}

export const isEmptyDetails = (p: ReviewDetailsPatch) => !p.favourite_aspects && !p.dislikes && !p.recommend && !p.reread;

export const detailsOf = (bookId: string, all: ReviewDetails[]) => all.find((d) => d.book_id === bookId);

/** Every word typed has to appear in the note, its chapter, or the book's title or author. */
export function filterNotes(notes: BookNote[], books: Book[], f: { q: string; bookId: string; spoilersOnly?: boolean }): BookNote[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const byId = new Map(books.map((b) => [b.id, b]));
  return notes.filter((n) => {
    if (f.bookId && n.book_id !== f.bookId) return false;
    if (f.spoilersOnly && !n.spoiler) return false;
    if (!words.length) return true;
    const b = byId.get(n.book_id);
    const hay = `${n.body} ${n.chapter ?? ""} ${b?.title ?? ""} ${b?.author ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function sortNotes(notes: BookNote[], order: "newest" | "oldest"): BookNote[] {
  const s = [...notes].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return order === "oldest" ? s.reverse() : s;
}

// ───────────── On this day in my reading life ─────────────

export interface DayItem {
  id: string;
  kind: "finished" | "started" | "memory" | "note" | "session";
  yearsAgo: number;
  date: string;
  book: Book;
  text: string;
}

const monthDay = (iso: string) => iso.slice(5, 10);
const yearOf = (iso: string) => Number(iso.slice(0, 4));
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Does a past date fall on today's month and day? A 29 February counts on 28 February in years without one. */
export function sameDay(past: string, today: string): boolean {
  if (!isISODate(past) || !isISODate(today)) return false;
  if (yearOf(past) >= yearOf(today)) return false;
  const md = monthDay(past);
  const t = monthDay(today);
  return md === t || (md === "02-29" && t === "02-28" && !leap(yearOf(today)));
}

/**
 * The books, memories and notes from this date in earlier years. Spoiler notes are left out
 * (a surprise shouldn't appear on its own). Newest year first.
 */
export function onThisDay(today: string, books: Book[], notes: BookNote[], sessions: ReadingSession[]): DayItem[] {
  const byId = new Map(books.map((b) => [b.id, b]));
  const out: DayItem[] = [];
  const add = (item: Omit<DayItem, "yearsAgo">) => out.push({ ...item, yearsAgo: yearOf(today) - yearOf(item.date) });
  for (const b of books) {
    if (b.status === "read" && b.date_finished && sameDay(b.date_finished, today)) add({ id: `f-${b.id}`, kind: "finished", date: b.date_finished, book: b, text: "You finished this book" });
    if (b.date_started && sameDay(b.date_started, today)) add({ id: `s-${b.id}`, kind: "started", date: b.date_started, book: b, text: "You started this book" });
    for (const q of b.quotes ?? []) {
      const d = q.created_at?.slice(0, 10);
      if (d && sameDay(d, today)) add({ id: `q-${q.id}`, kind: "memory", date: d, book: b, text: q.text });
    }
  }
  for (const n of notes) {
    const b = byId.get(n.book_id);
    const d = n.created_at.slice(0, 10);
    if (b && !n.spoiler && sameDay(d, today)) add({ id: `n-${n.id}`, kind: "note", date: d, book: b, text: n.body });
  }
  // One line per book per day for reading sessions.
  const pages = new Map<string, { date: string; pages: number }>();
  for (const s of sessions) {
    if (!sameDay(s.session_date, today)) continue;
    const key = `${s.book_id}|${s.session_date}`;
    const g = pages.get(key) ?? { date: s.session_date, pages: 0 };
    g.pages += s.pages_read;
    pages.set(key, g);
  }
  for (const [key, g] of pages) {
    const b = byId.get(key.split("|")[0]);
    if (b) add({ id: `r-${key}`, kind: "session", date: g.date, book: b, text: `You read ${g.pages} ${g.pages === 1 ? "page" : "pages"}` });
  }
  return out.sort((a, b) => a.yearsAgo - b.yearsAgo || a.id.localeCompare(b.id));
}

export const yearsAgoText = (n: number) => (n === 1 ? "1 year ago" : `${n} years ago`);
