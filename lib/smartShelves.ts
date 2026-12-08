/**
 * Smart shelves: lists that fill themselves from rules ("five-star books", "never started",
 * "finished this month"). A smart shelf never moves a book or copies it: it is only a saved
 * question asked of your library, so a book can be on any number of them and stays where it
 * stands in your room.
 *
 * Pure functions, no React or storage. Every rule uses data SelfShelf actually keeps (status,
 * rating, favourite, author, genre, collection tags, dates, sessions). Rules that would need data
 * we don't store yet (language, purchase date, format) are not offered; they arrive with the
 * Collection Manager.
 */
import { addDays } from "./tracker";
import { authorKey } from "./stats";
import type { Book, ReadStatus } from "./types";

export interface SmartRules {
  /** Any of these statuses. */
  statuses?: ReadStatus[];
  /** At least this many stars (0.5 to 5). */
  minRating?: number;
  favourite?: boolean;
  /** The author's name contains this (ignores capitals, dots and titles). */
  author?: string;
  /** The genre contains this. */
  genre?: string;
  /** In this collection (a tag). */
  tag?: string;
  /** Finished this month, this year or in the last 30 days. */
  finished?: "month" | "year" | "30d";
  /** Added to your library in the last 30 days or this year. */
  added?: "30d" | "year";
  /** Not finished, no page recorded, no start date and no logged session. */
  neverStarted?: boolean;
}

export interface SmartShelf {
  id: string;
  user_id: string;
  name: string;
  rules: SmartRules;
  position: number;
  created_at: string;
  updated_at: string;
}

/** Built-in shelves: always there, nothing to save. */
export const PRESET_SHELVES: { id: string; name: string; rules: SmartRules }[] = [
  { id: "preset-unread", name: "Unread", rules: { statuses: ["to_read"] } },
  { id: "preset-never-started", name: "Never started", rules: { neverStarted: true } },
  { id: "preset-five-star", name: "Five stars", rules: { minRating: 5 } },
  { id: "preset-favourites", name: "Favourites", rules: { favourite: true } },
  { id: "preset-finished-month", name: "Finished this month", rules: { finished: "month" } },
  { id: "preset-recently-finished", name: "Recently finished", rules: { finished: "30d" } },
  { id: "preset-recently-added", name: "Recently added", rules: { added: "30d" } },
];

const STATUSES: readonly ReadStatus[] = ["read", "reading", "to_read", "dnf"];
export const STATUS_LABEL: Record<ReadStatus, string> = { read: "Finished", reading: "Reading", to_read: "Want to read", dnf: "Didn’t finish" };

export const MAX_SMART_SHELVES = 20;

const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.trim().slice(0, max);
  return t || undefined;
};

/** Rules read back from the database (or a file) are untrusted: keep only what's valid. */
export function cleanRules(raw: unknown): SmartRules {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const out: SmartRules = {};
  if (Array.isArray(r.statuses)) {
    const s = STATUSES.filter((x) => (r.statuses as unknown[]).includes(x));
    if (s.length) out.statuses = s;
  }
  if (typeof r.minRating === "number" && r.minRating >= 0.5 && r.minRating <= 5) out.minRating = Math.round(r.minRating * 2) / 2;
  if (r.favourite === true) out.favourite = true;
  const author = text(r.author, 60);
  if (author) out.author = author;
  const genre = text(r.genre, 60);
  if (genre) out.genre = genre;
  const tag = text(r.tag, 40);
  if (tag) out.tag = tag;
  if (r.finished === "month" || r.finished === "year" || r.finished === "30d") out.finished = r.finished;
  if (r.added === "30d" || r.added === "year") out.added = r.added;
  if (r.neverStarted === true) out.neverStarted = true;
  return out;
}

export const isEmptyRules = (r: SmartRules) => Object.keys(cleanRules(r)).length === 0;

export interface SmartContext {
  today: string;
  /** Ids of books that have at least one logged reading session. */
  sessionBookIds: ReadonlySet<string>;
}

/** Does a book belong on a shelf with these rules? Every rule that's set has to hold. */
export function matchesSmart(book: Book, rules: SmartRules, ctx: SmartContext): boolean {
  if (isEmptyRules(rules)) return false;
  const r = cleanRules(rules);
  if (r.statuses && !r.statuses.includes(book.status)) return false;
  if (r.minRating !== undefined && !(book.rating >= r.minRating)) return false;
  if (r.favourite && !book.favourite) return false;
  if (r.author && !authorKey(book.author).includes(authorKey(r.author))) return false;
  if (r.genre && !(book.genre ?? "").toLowerCase().includes(r.genre.toLowerCase())) return false;
  if (r.tag && !(book.tags ?? []).includes(r.tag)) return false;
  if (r.finished) {
    const d = book.status === "read" ? book.date_finished : null;
    if (!d) return false;
    const ok = r.finished === "month" ? d.startsWith(ctx.today.slice(0, 7)) : r.finished === "year" ? d.startsWith(ctx.today.slice(0, 4)) : d >= addDays(ctx.today, -30) && d <= ctx.today;
    if (!ok) return false;
  }
  if (r.added) {
    const d = book.created_at.slice(0, 10);
    if (r.added === "year" ? !d.startsWith(ctx.today.slice(0, 4)) : d < addDays(ctx.today, -30)) return false;
  }
  if (r.neverStarted) {
    if (book.status === "read" || book.status === "reading" || book.status === "dnf") return false;
    if ((book.current_page ?? 0) > 0 || book.date_started || ctx.sessionBookIds.has(book.id)) return false;
  }
  return true;
}

/** The books on a smart shelf, in a sensible order: recently finished first for finish rules, else newest added. */
export function booksOnShelf(books: Book[], rules: SmartRules, ctx: SmartContext): Book[] {
  const found = books.filter((b) => matchesSmart(b, rules, ctx));
  const byFinish = Boolean(cleanRules(rules).finished);
  return found.sort((a, b) => (byFinish ? (b.date_finished ?? "").localeCompare(a.date_finished ?? "") : b.created_at.localeCompare(a.created_at)));
}

/** The rules in plain words, one phrase each, for showing what a shelf collects. */
export function describeRules(rules: SmartRules): string[] {
  const r = cleanRules(rules);
  const out: string[] = [];
  if (r.statuses) out.push(r.statuses.map((s) => STATUS_LABEL[s]).join(" or "));
  if (r.minRating !== undefined) out.push(r.minRating === 5 ? "Rated 5 stars" : `Rated ${r.minRating}+ stars`);
  if (r.favourite) out.push("Favourites");
  if (r.author) out.push(`Author contains “${r.author}”`);
  if (r.genre) out.push(`Genre contains “${r.genre}”`);
  if (r.tag) out.push(`In the “${r.tag}” collection`);
  if (r.finished) out.push(r.finished === "month" ? "Finished this month" : r.finished === "year" ? "Finished this year" : "Finished in the last 30 days");
  if (r.added) out.push(r.added === "year" ? "Added this year" : "Added in the last 30 days");
  if (r.neverStarted) out.push("Never started");
  return out;
}
