/**
 * Collection Manager logic: pure functions only (no React, no storage), shared by the browser-only
 * store, the Supabase screens and the tests.
 *
 * Three rules this file protects:
 *  1. A title is one catalogue entry; its editions and copies hang off it, so three editions of one
 *     book are never three books.
 *  2. Money keeps its currency. Nothing here ever adds amounts from different currencies.
 *  3. A statistic is only given when it can be worked out from what's stored (the collection value
 *     is "at purchase price", never a market guess).
 */
import { authorCounts, topCounts } from "./stats";
import { isISODate } from "./tracker";
import type { Book, BookCopy, BookEdition, BookLoan, BookLocation, CollectionData, CollectionKind, CollectionMap, Condition, CopyFormat, Ownership, WishlistItem } from "./types";

// ───────────── vocabulary ─────────────

export const FORMATS: readonly CopyFormat[] = ["physical", "ebook", "audiobook"];
export const FORMAT_LABEL: Record<CopyFormat, string> = { physical: "Physical", ebook: "Ebook", audiobook: "Audiobook" };
export const OWNERSHIPS: readonly Ownership[] = ["owned", "gifted", "borrowed", "sold", "archived"];
export const OWNERSHIP_LABEL: Record<Ownership, string> = { owned: "Owned", gifted: "Gifted to me", borrowed: "Borrowed", sold: "Sold", archived: "Archived" };
export const CONDITIONS: readonly Condition[] = ["new", "like_new", "good", "fair", "poor"];
export const CONDITION_LABEL: Record<Condition, string> = { new: "New", like_new: "Like new", good: "Good", fair: "Fair", poor: "Poor" };
export const PRIORITY_LABEL: Record<1 | 2 | 3, string> = { 1: "High", 2: "Medium", 3: "Low" };
export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED", "JPY"] as const;

/** A copy you have on your shelf (or device) right now: owned or received as a gift. */
export const isHeld = (c: Pick<BookCopy, "ownership">) => c.ownership === "owned" || c.ownership === "gifted";

// ───────────── ISBN ─────────────

/** Spaces and hyphens removed, a trailing x made capital. */
export const cleanIsbn = (raw: string): string => raw.replace(/[\s-]/g, "").toUpperCase();

export function isbn10Valid(s: string): boolean {
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (10 - i) * (s[i] === "X" ? 10 : Number(s[i]));
  return sum % 11 === 0;
}

export function isbn13Valid(s: string): boolean {
  if (!/^\d{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(s[i]) * (i % 2 ? 3 : 1);
  return sum % 10 === 0;
}

/** One ISBN field → the right column. Returns an error message when it isn't a valid ISBN. */
export function splitIsbn(raw: string): { isbn10: string | null; isbn13: string | null; error?: string } {
  const s = cleanIsbn(raw);
  if (!s) return { isbn10: null, isbn13: null };
  if (s.length === 10) return isbn10Valid(s) ? { isbn10: s, isbn13: null } : { isbn10: null, isbn13: null, error: "That ISBN-10 doesn’t check out. Check the digits." };
  if (s.length === 13) return isbn13Valid(s) ? { isbn10: null, isbn13: s } : { isbn10: null, isbn13: null, error: "That ISBN-13 doesn’t check out. Check the digits." };
  return { isbn10: null, isbn13: null, error: "An ISBN has 10 or 13 digits." };
}

// ───────────── money ─────────────

export const cleanCurrency = (s: string | null | undefined): string | null => {
  const c = (s ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(c) ? c : null;
};

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export interface CurrencyTotal {
  currency: string;
  total: number;
  copies: number;
}

/** The cost of the copies you hold, one total per currency. Currencies are never mixed. */
export function valueByCurrency(copies: BookCopy[]): { totals: CurrencyTotal[]; unpriced: number } {
  const cents = new Map<string, { cents: number; copies: number }>();
  let unpriced = 0;
  for (const c of copies) {
    if (!isHeld(c)) continue;
    if (c.purchase_price == null || !c.currency) {
      unpriced++;
      continue;
    }
    const g = cents.get(c.currency) ?? { cents: 0, copies: 0 };
    g.cents += Math.round(c.purchase_price * 100);
    g.copies += 1;
    cents.set(c.currency, g);
  }
  const totals = [...cents].map(([currency, g]) => ({ currency, total: g.cents / 100, copies: g.copies })).sort((a, b) => b.copies - a.copies || a.currency.localeCompare(b.currency));
  return { totals, unpriced };
}

// ───────────── loans ─────────────

export const isOpenLoan = (l: Pick<BookLoan, "returned_date">) => !l.returned_date;
export const openLoanOf = (copyId: string, loans: BookLoan[]) => loans.find((l) => l.copy_id === copyId && isOpenLoan(l));
export const isOverdue = (l: BookLoan, today: string) => isOpenLoan(l) && Boolean(l.expected_return) && (l.expected_return as string) < today;

// ───────────── validation ─────────────

const len = (s: string | null | undefined, max: number) => (s ?? "").length <= max;
const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const httpUrl = (s: string) => /^https?:\/\/\S+$/i.test(s) && s.length <= 600;

export interface CheckContext {
  c: CollectionData;
  books: Book[];
  today: string;
}

function checkMoney(price: number | null | undefined, currency: string | null | undefined, what: string): string | null {
  if (price == null) return null;
  if (!num(price) || price < 0 || price > 1_000_000_000) return `Enter a ${what} of 0 or more.`;
  if (!cleanCurrency(currency)) return `Choose the currency of the ${what}, so amounts are never added across currencies.`;
  return null;
}

export function validateLocation(row: Partial<BookLocation>, { c }: CheckContext, editingId?: string): string | null {
  const name = (row.name ?? "").trim();
  if (!name) return "Give the location a name.";
  if (name.length > 60) return "Keep the location name under 60 characters.";
  if (c.locations.some((l) => l.id !== editingId && l.name.trim().toLowerCase() === name.toLowerCase())) return "You already have a location with that name.";
  return null;
}

export function validateEdition(row: Partial<BookEdition>, { c, books }: CheckContext, editingId?: string): string | null {
  if (!row.book_id || !books.some((b) => b.id === row.book_id)) return "Choose which book this is an edition of.";
  if (!len(row.label, 120) || !len(row.publisher, 120) || !len(row.language, 40)) return "One of the text fields is too long.";
  if (row.isbn10 && !isbn10Valid(row.isbn10)) return "That ISBN-10 doesn’t check out. Check the digits.";
  if (row.isbn13 && !isbn13Valid(row.isbn13)) return "That ISBN-13 doesn’t check out. Check the digits.";
  if (!row.label?.trim() && !row.isbn10 && !row.isbn13 && !row.publisher?.trim()) return "Add a label, an ISBN or a publisher so you can tell this edition apart.";
  if (row.isbn13 && c.editions.some((e) => e.id !== editingId && e.isbn13 === row.isbn13)) return "You already have an edition with that ISBN-13.";
  if (row.publication_date && !isISODate(row.publication_date)) return "That publication date isn’t valid.";
  if (row.page_count != null && (!Number.isInteger(row.page_count) || row.page_count < 1 || row.page_count > 100_000)) return "Page count has to be a whole number from 1 up.";
  if (row.format && !FORMATS.includes(row.format)) return "Choose a format from the list.";
  if (row.cover_url && !httpUrl(row.cover_url)) return "The cover link has to start with http:// or https://.";
  return null;
}

export function validateCopy(row: Partial<BookCopy>, { c, books, today }: CheckContext, editingId?: string): string | null {
  if (!row.book_id || !books.some((b) => b.id === row.book_id)) return "Choose the book this copy is of.";
  if (!row.format || !FORMATS.includes(row.format)) return "Choose a format.";
  if (!row.ownership || !OWNERSHIPS.includes(row.ownership)) return "Choose how you have this copy.";
  if (row.edition_id) {
    const e = c.editions.find((x) => x.id === row.edition_id);
    if (!e || e.book_id !== row.book_id) return "That edition belongs to a different book.";
  }
  if (row.location_id && !c.locations.some((l) => l.id === row.location_id)) return "That location no longer exists.";
  if (row.purchase_date) {
    if (!isISODate(row.purchase_date)) return "That purchase date isn’t valid.";
    if (row.purchase_date > today) return "The purchase date can’t be in the future.";
  }
  if (row.ownership === "borrowed" && row.purchase_price != null) return "A borrowed copy has no purchase price.";
  const money = checkMoney(row.purchase_price, row.currency, "purchase price");
  if (money) return money;
  if (row.condition && !CONDITIONS.includes(row.condition)) return "Choose a condition from the list.";
  if (!len(row.purchase_source, 120) || !len(row.shelf_name, 60) || !len(row.storage_box, 60)) return "One of the text fields is too long.";
  if (!len(row.notes, 1000)) return "Keep notes under 1,000 characters.";
  // A copy that is out on loan has to stay a copy you hold (or borrowed).
  const open = editingId ? openLoanOf(editingId, c.loans) : undefined;
  if (open?.direction === "lent" && !isHeld({ ownership: row.ownership })) return "This copy is lent out. Mark it returned before you sell or archive it.";
  if (open?.direction === "borrowed" && row.ownership !== "borrowed") return "This copy is on loan to you. Mark it returned first.";
  return null;
}

export function validateLoan(row: Partial<BookLoan>, { c, today }: CheckContext, editingId?: string): string | null {
  const copy = c.copies.find((x) => x.id === row.copy_id);
  if (!copy) return "Choose a copy.";
  if (row.direction !== "lent" && row.direction !== "borrowed") return "Say whether you lent it or borrowed it.";
  if (row.direction === "lent" && !isHeld(copy)) return "You can only lend a copy you own.";
  if (row.direction === "borrowed" && copy.ownership !== "borrowed") return "Only a copy marked Borrowed can have a lender.";
  const person = (row.person ?? "").trim();
  if (!person) return row.direction === "lent" ? "Who did you lend it to?" : "Who did you borrow it from?";
  if (person.length > 80) return "Keep the name under 80 characters.";
  if (!row.lent_date || !isISODate(row.lent_date)) return "Choose the date.";
  if (row.lent_date > today) return "That date hasn’t happened yet.";
  if (row.expected_return && (!isISODate(row.expected_return) || row.expected_return < row.lent_date)) return "The expected return date can’t be before the date it went out.";
  if (row.returned_date && (!isISODate(row.returned_date) || row.returned_date < row.lent_date || row.returned_date > today)) return "The return date has to be between the day it went out and today.";
  if (!len(row.note, 500)) return "Keep the note under 500 characters.";
  if (!row.returned_date && c.loans.some((l) => l.id !== editingId && l.copy_id === row.copy_id && isOpenLoan(l))) return "That copy is already out on loan. Mark it returned first.";
  return null;
}

export function validateWishlist(row: Partial<WishlistItem>, { books }: CheckContext): string | null {
  if (!(row.title ?? "").trim()) return "What’s the book called?";
  if (!len(row.title, 200) || !len(row.author, 200) || !len(row.desired_edition, 120) || !len(row.notes, 1000)) return "One of the text fields is too long.";
  if (row.priority !== 1 && row.priority !== 2 && row.priority !== 3) return "Choose a priority.";
  if (row.status !== "wanted" && row.status !== "ordered" && row.status !== "purchased") return "Choose a status.";
  if (row.preferred_format && !FORMATS.includes(row.preferred_format)) return "Choose a format from the list.";
  if (row.book_id && !books.some((b) => b.id === row.book_id)) return "That book isn’t in your library.";
  const money = checkMoney(row.target_price, row.currency, "target price");
  if (money) return money;
  if (row.store_url && !httpUrl(row.store_url)) return "The store link has to start with http:// or https://.";
  return null;
}

export function validateBookMeta(row: { series?: string | null; series_order?: number | null; language?: string | null }): string | null {
  if (!len(row.series, 120)) return "Keep the series name under 120 characters.";
  if (!len(row.language, 40)) return "Keep the language under 40 characters.";
  if (row.series_order != null && (!num(row.series_order) || row.series_order < 0 || row.series_order > 9999)) return "The place in the series has to be 0 or more.";
  if (row.series_order != null && !row.series?.trim()) return "Add the series name too, or clear the number.";
  return null;
}

export function validateRow(kind: CollectionKind, row: Partial<CollectionMap[CollectionKind]>, ctx: CheckContext, editingId?: string): string | null {
  switch (kind) {
    case "locations":
      return validateLocation(row as Partial<BookLocation>, ctx, editingId);
    case "editions":
      return validateEdition(row as Partial<BookEdition>, ctx, editingId);
    case "copies":
      return validateCopy(row as Partial<BookCopy>, ctx, editingId);
    case "loans":
      return validateLoan(row as Partial<BookLoan>, ctx, editingId);
    case "wishlist":
      return validateWishlist(row as Partial<WishlistItem>, ctx);
  }
}

// ───────────── keeping the in-memory data in step with the database's cascades ─────────────

/** Replace the row with this id, or add it. */
export function applyUpsert<K extends CollectionKind>(c: CollectionData, kind: K, row: CollectionMap[K]): CollectionData {
  const list = c[kind] as CollectionMap[K][];
  const i = list.findIndex((r) => r.id === row.id);
  const next = i >= 0 ? list.map((r) => (r.id === row.id ? row : r)) : [...list, row];
  return { ...c, [kind]: next };
}

/** Delete a row and do what the database does: a location or edition that goes leaves its copies unplaced; a copy that goes takes its loans. */
export function applyDelete(c: CollectionData, kind: CollectionKind, id: string): CollectionData {
  switch (kind) {
    case "locations":
      return { ...c, locations: c.locations.filter((l) => l.id !== id), copies: c.copies.map((x) => (x.location_id === id ? { ...x, location_id: null } : x)) };
    case "editions":
      return { ...c, editions: c.editions.filter((e) => e.id !== id), copies: c.copies.map((x) => (x.edition_id === id ? { ...x, edition_id: null } : x)) };
    case "copies":
      return { ...c, copies: c.copies.filter((x) => x.id !== id), loans: c.loans.filter((l) => l.copy_id !== id) };
    case "loans":
      return { ...c, loans: c.loans.filter((l) => l.id !== id) };
    case "wishlist":
      return { ...c, wishlist: c.wishlist.filter((w) => w.id !== id) };
  }
}

/** A book was removed from the library: its editions, copies and loans go; wishlist items stay but forget the link. */
export function applyBookRemoved(c: CollectionData, bookId: string): CollectionData {
  const gone = new Set(c.copies.filter((x) => x.book_id === bookId).map((x) => x.id));
  return {
    ...c,
    editions: c.editions.filter((e) => e.book_id !== bookId),
    copies: c.copies.filter((x) => x.book_id !== bookId),
    loans: c.loans.filter((l) => !gone.has(l.copy_id)),
    wishlist: c.wishlist.map((w) => (w.book_id === bookId ? { ...w, book_id: null } : w)),
  };
}

// ───────────── tables ─────────────

export interface BookRow {
  book: Book;
  copies: BookCopy[];
  /** Copies you hold right now. */
  held: number;
  formats: CopyFormat[];
  locations: string[];
  lent: boolean;
}

export const locationName = (c: CollectionData, id: string | null): string | null => (id ? (c.locations.find((l) => l.id === id)?.name ?? null) : null);

/** One row per book (never per copy), with what you have of it. */
export function bookRows(books: Book[], c: CollectionData): BookRow[] {
  const byBook = new Map<string, BookCopy[]>();
  for (const x of c.copies) byBook.set(x.book_id, [...(byBook.get(x.book_id) ?? []), x]);
  const lentCopies = new Set(c.loans.filter((l) => l.direction === "lent" && isOpenLoan(l)).map((l) => l.copy_id));
  return books.map((book) => {
    const copies = byBook.get(book.id) ?? [];
    const held = copies.filter(isHeld);
    return {
      book,
      copies,
      held: held.length,
      formats: FORMATS.filter((f) => held.some((x) => x.format === f)),
      locations: [...new Set(held.map((x) => locationName(c, x.location_id)).filter((n): n is string => Boolean(n)))].sort(),
      lent: held.some((x) => lentCopies.has(x.id)),
    };
  });
}

/** Every word you typed has to appear somewhere in the text. */
export function textMatch(haystack: string, query: string): boolean {
  const h = haystack.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => h.includes(w));
}

export type SortDir = "asc" | "desc";

/** Sort by a key; empty values always go last. Text compares with numbers in order ("2" before "10"). */
export function sortBy<T>(items: T[], key: (t: T) => string | number | null | undefined, dir: SortDir = "asc"): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    const ea = ka == null || ka === "";
    const eb = kb == null || kb === "";
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    if (typeof ka === "number" && typeof kb === "number") return (ka - kb) * sign;
    return String(ka).localeCompare(String(kb), undefined, { numeric: true, sensitivity: "base" }) * sign;
  });
}

export function paginate<T>(items: T[], page: number, size: number): { rows: T[]; page: number; pages: number; total: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { rows: items.slice((p - 1) * size, p * size), page: p, pages, total: items.length };
}

// ───────────── analytics ─────────────

export interface InventorySummary {
  /** Copies you hold, by format. */
  physical: number;
  ebooks: number;
  audiobooks: number;
  /** Titles with at least one copy you hold. */
  booksOwned: number;
  lentNow: number;
  borrowedNow: number;
  overdue: number;
  value: CurrencyTotal[];
  unpriced: number;
  byFormat: [string, number][];
  byLocation: [string, number][];
  byAuthor: [string, number][];
  byGenre: [string, number][];
}

export function inventorySummary(books: Book[], c: CollectionData, today: string): InventorySummary {
  const held = c.copies.filter(isHeld);
  const heldBookIds = new Set(held.map((x) => x.book_id));
  const owned = books.filter((b) => heldBookIds.has(b.id));
  const open = c.loans.filter(isOpenLoan);
  const { totals, unpriced } = valueByCurrency(c.copies);
  const count = (f: CopyFormat) => held.filter((x) => x.format === f).length;
  return {
    physical: count("physical"),
    ebooks: count("ebook"),
    audiobooks: count("audiobook"),
    booksOwned: owned.length,
    lentNow: open.filter((l) => l.direction === "lent").length,
    borrowedNow: open.filter((l) => l.direction === "borrowed").length,
    overdue: open.filter((l) => isOverdue(l, today)).length,
    value: totals,
    unpriced,
    byFormat: FORMATS.map((f): [string, number] => [FORMAT_LABEL[f], count(f)]).filter(([, n]) => n > 0),
    byLocation: topCounts(held.map((x) => locationName(c, x.location_id) ?? "No location set"), 10),
    byAuthor: authorCounts(owned, 8),
    byGenre: topCounts(owned.map((b) => b.genre), 8),
  };
}

/** A short label for a copy: the title, then its edition. */
export function copyLabel(copy: BookCopy, books: Book[], c: CollectionData): string {
  const b = books.find((x) => x.id === copy.book_id);
  const e = c.editions.find((x) => x.id === copy.edition_id);
  const edition = e ? e.label || e.publisher || e.isbn13 || e.isbn10 : null;
  return `${b?.title ?? "A book"}${edition ? ` · ${edition}` : ""} · ${FORMAT_LABEL[copy.format]}`;
}
