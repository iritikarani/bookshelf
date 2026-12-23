/**
 * Reading Tracker logic: pure functions only (no React, no storage), so every number on the
 * tracker can be checked on its own. Dates are plain "YYYY-MM-DD" strings in the reader's own
 * calendar; arithmetic goes through UTC midnight so daylight-saving changes never shift a day.
 *
 * Honesty rule: a statistic is only shown when it can be worked out from what's stored. Pages and
 * minutes come from logged sessions, finished books from each book's finish date, and anything
 * that would need data we don't keep (language, audiobook minutes…) isn't calculated here.
 */
import { authorCounts, topCounts } from "./stats";
import type { Book, BookDraft, GoalMetric, GoalPeriod, ReadingGoal, ReadingSession, SessionDraft } from "./types";

// ───────────────────────── dates ─────────────────────────

const DAY_MS = 86_400_000;

const toUTC = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUTC = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const isISODate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUTC(toUTC(s)) === s;
export const addDays = (iso: string, n: number): string => fromUTC(toUTC(iso) + n * DAY_MS);
export const daysBetween = (a: string, b: string): number => Math.round((toUTC(b) - toUTC(a)) / DAY_MS);
/** The Monday of the week an ISO date falls in. */
export const weekStart = (iso: string): string => addDays(iso, -((new Date(toUTC(iso)).getUTCDay() + 6) % 7));
export const monthStart = (iso: string): string => `${iso.slice(0, 7)}-01`;
export const monthEnd = (iso: string): string => {
  const [y, m] = iso.split("-").map(Number);
  return fromUTC(Date.UTC(y, m, 0)); // day 0 of the next month = the last day of this one
};

/** The first and last day (inclusive) of the current day, week (Mon–Sun) or month. */
export function periodRange(period: GoalPeriod | "year", today: string): [string, string] {
  if (period === "day") return [today, today];
  if (period === "week") return [weekStart(today), addDays(weekStart(today), 6)];
  if (period === "month") return [monthStart(today), monthEnd(today)];
  const y = today.slice(0, 4);
  return [`${y}-01-01`, `${y}-12-31`];
}

const inRange = (iso: string | null | undefined, [from, to]: [string, string]) => Boolean(iso) && iso! >= from && iso! <= to;

export function fmtMinutes(total: number): string {
  const m = Math.max(0, Math.round(total));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${String(rest).padStart(2, "0")}m` : `${h}h`;
}

// ───────────────────────── logging a session ─────────────────────────

export interface SessionInput {
  book_id: string;
  session_date: string;
  start_page: number | null;
  end_page: number | null;
  duration_minutes: number | null;
  note?: string | null;
}

/** A message for the reader when the session can't be saved as entered, or null when it's fine. */
export function validateSession(input: SessionInput, book: Pick<Book, "pages" | "title"> | undefined, existing: ReadingSession[], today: string): string | null {
  if (!book) return "Choose the book you read.";
  if (!isISODate(input.session_date)) return "Choose the day you read.";
  if (input.session_date > today) return "That day hasn’t happened yet. Choose today or an earlier day.";
  const { start_page: start, end_page: end } = input;
  if (start == null || !Number.isInteger(start) || start < 0) return "Enter the page you started on (0 or more).";
  if (end == null || !Number.isInteger(end)) return "Enter the page you stopped on.";
  if (end <= start) return "The page you stopped on has to be after the page you started on.";
  if (end > 100_000) return "That page number looks too high.";
  if (book.pages && end > book.pages) return `“${book.title}” has ${book.pages} pages, so the last page can’t be ${end}. Fix the page count on the book if it’s wrong.`;
  const d = input.duration_minutes;
  if (d != null && (!Number.isInteger(d) || d < 0 || d > 1440)) return "Reading time has to be between 0 minutes and 24 hours.";
  if ((input.note ?? "").length > 500) return "Keep the note under 500 characters.";
  const twin = existing.find((s) => s.book_id === input.book_id && s.session_date === input.session_date && s.start_page === start && s.end_page === end);
  if (twin) return `You already logged pages ${start}–${end} of this book on that day.`;
  return null;
}

/** The row to save for a validated input. */
export function toDraft(input: SessionInput, clientId: string): SessionDraft {
  return {
    book_id: input.book_id,
    session_date: input.session_date,
    start_page: input.start_page as number,
    end_page: input.end_page as number,
    duration_minutes: input.duration_minutes,
    note: input.note?.trim() ? input.note.trim() : null,
    client_id: clientId,
  };
}

/**
 * How a logged session moves the book itself, so the reader never updates two places:
 * the page, the status (Want to read / Didn't finish → Reading), the start date, and, only when
 * the reader said they finished, the finished status and date. Finished books are left alone.
 */
export function progressPatch(book: Book, draft: Pick<SessionDraft, "session_date" | "end_page">, finished: boolean): Partial<BookDraft> {
  if (book.status === "read") return {};
  const started = book.date_started ?? draft.session_date;
  if (finished) {
    return {
      status: "read",
      current_page: book.pages ?? draft.end_page,
      date_started: started,
      date_finished: book.date_finished ?? draft.session_date,
    };
  }
  if (book.status === "reading") return { current_page: Math.max(book.current_page ?? 0, draft.end_page), date_started: started };
  return { status: "reading", current_page: draft.end_page, date_started: started };
}

/**
 * Sessions as they should be counted: a page is never counted twice. Each one starts no earlier
 * than the furthest page already logged for that book, so overlapping rows (old ones too) only add
 * the new pages. Stored rows aren't changed. Sessions dated after a book's finish date are a
 * re-read and are left as they are.
 */
export function countedSessions(sessions: ReadingSession[], books: Pick<Book, "id" | "date_finished">[]): ReadingSession[] {
  const finished = new Map(books.map((b) => [b.id, b.date_finished]));
  const reached = new Map<string, number>();
  const counted = new Map<string, ReadingSession>();
  const oldestFirst = [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date) || a.start_page - b.start_page || a.end_page - b.end_page);
  for (const s of oldestFirst) {
    const done = finished.get(s.book_id);
    if (done && s.session_date > done) continue;
    const from = Math.min(s.end_page, Math.max(s.start_page, reached.get(s.book_id) ?? 0));
    counted.set(s.id, { ...s, start_page: from, pages_read: s.end_page - from });
    reached.set(s.book_id, Math.max(reached.get(s.book_id) ?? 0, s.end_page));
  }
  return sessions.map((s) => counted.get(s.id) ?? s);
}

// ───────────────────────── totals, streaks, goals ─────────────────────────

export interface DayTotals {
  pages: number;
  minutes: number;
  sessions: number;
}

export function totalsByDay(sessions: ReadingSession[]): Map<string, DayTotals> {
  const map = new Map<string, DayTotals>();
  for (const s of sessions) {
    const t = map.get(s.session_date) ?? { pages: 0, minutes: 0, sessions: 0 };
    t.pages += s.pages_read;
    t.minutes += s.duration_minutes ?? 0;
    t.sessions += 1;
    map.set(s.session_date, t);
  }
  return map;
}

export interface StreakRun {
  start: string;
  end: string;
  length: number;
}

/** Every run of consecutive days with at least one session, longest first. */
export function streakRuns(days: Iterable<string>): StreakRun[] {
  const sorted = [...new Set(days)].sort();
  const runs: StreakRun[] = [];
  let start = "";
  let prev = "";
  for (const d of sorted) {
    if (prev && daysBetween(prev, d) === 1) {
      prev = d;
      continue;
    }
    if (start) runs.push({ start, end: prev, length: daysBetween(start, prev) + 1 });
    start = d;
    prev = d;
  }
  if (start) runs.push({ start, end: prev, length: daysBetween(start, prev) + 1 });
  return runs.sort((a, b) => b.length - a.length || b.end.localeCompare(a.end));
}

/** The streak you're on (still alive if you read yesterday) and your best ever. */
export function readingStreak(days: Set<string>, today: string): { current: number; longest: number } {
  let day = days.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (days.has(day)) {
    current++;
    day = addDays(day, -1);
  }
  return { current, longest: streakRuns(days)[0]?.length ?? 0 };
}

/** How much of a measure falls in a date range: finished books, pages or minutes from sessions. */
export function valueInRange(metric: GoalMetric, range: [string, string], sessions: ReadingSession[], books: Book[]): number {
  if (metric === "books") return books.filter((b) => b.status === "read" && inRange(b.date_finished, range)).length;
  let sum = 0;
  for (const s of sessions) if (inRange(s.session_date, range)) sum += metric === "pages" ? s.pages_read : (s.duration_minutes ?? 0);
  return sum;
}

/** The recurring goals a reader can set (the yearly book goal lives on the profile). */
export const GOAL_CHOICES: { period: GoalPeriod; metric: GoalMetric }[] = [
  { period: "month", metric: "books" },
  { period: "day", metric: "pages" },
];

export interface GoalProgress {
  id: string;
  /** "year" is the yearly book goal that lives on the profile. */
  period: GoalPeriod | "year";
  metric: GoalMetric;
  target: number;
  value: number;
  /** 0 to 1 (capped); the raw value can be higher. */
  ratio: number;
  done: boolean;
}

export function goalProgress(
  goals: ReadingGoal[],
  yearlyBooks: number | null | undefined,
  sessions: ReadingSession[],
  books: Book[],
  today: string,
): GoalProgress[] {
  const out: GoalProgress[] = [];
  const make = (id: string, period: GoalProgress["period"], metric: GoalMetric, target: number): GoalProgress => {
    const value = valueInRange(metric, periodRange(period, today), sessions, books);
    return { id, period, metric, target, value, ratio: Math.min(1, value / target), done: value >= target };
  };
  if (yearlyBooks && yearlyBooks > 0) out.push(make("year-books", "year", "books", yearlyBooks));
  // Only the goals a reader can set today (older week or minutes goals are left in the database, just not shown).
  for (const g of goals) if (g.enabled && GOAL_CHOICES.some((c) => c.period === g.period && c.metric === g.metric)) out.push(make(g.id, g.period, g.metric, g.target));
  return out;
}

// ───────────────────────── per book ─────────────────────────

export interface FinishEstimate {
  pagesPerDay: number;
  daysLeft: number;
  date: string;
}

/**
 * When you'll finish at your recent pace. Only given when there's something to base it on:
 * the book's page count and your page, and sessions on at least two different days in the last
 * 30 days. The pace is pages read since your first session in that window, per calendar day
 * (rest days count), so it's neither flattering nor gloomy.
 */
export function estimateFinish(book: Book, sessions: ReadingSession[], today: string): FinishEstimate | null {
  if (book.status !== "reading" || !book.pages || book.current_page == null) return null;
  const remaining = book.pages - book.current_page;
  if (remaining <= 0) return null;
  const since = addDays(today, -29);
  const mine = sessions.filter((s) => s.book_id === book.id && s.session_date >= since && s.session_date <= today);
  const dates = [...new Set(mine.map((s) => s.session_date))].sort();
  if (dates.length < 2) return null;
  const pages = mine.reduce((n, s) => n + s.pages_read, 0);
  const span = daysBetween(dates[0], today) + 1;
  const pagesPerDay = pages / span;
  if (pagesPerDay <= 0) return null;
  const daysLeft = Math.ceil(remaining / pagesPerDay);
  if (daysLeft > 3650) return null;
  return { pagesPerDay, daysLeft, date: addDays(today, daysLeft) };
}

/** Sessions for one book, newest first. */
export const sessionsOfBook = (sessions: ReadingSession[], bookId: string) =>
  sessions.filter((s) => s.book_id === bookId).sort((a, b) => b.session_date.localeCompare(a.session_date) || b.created_at.localeCompare(a.created_at));

// ───────────────────────── analytics ─────────────────────────

export interface MonthPoint {
  label: string;
  books: number;
  pages: number;
  minutes: number;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Finished books, pages and minutes for each month of a year. */
export function monthlySeries(sessions: ReadingSession[], books: Book[], year: number): MonthPoint[] {
  const pts: MonthPoint[] = MONTH_LABELS.map((label) => ({ label, books: 0, pages: 0, minutes: 0 }));
  const prefix = `${year}-`;
  for (const s of sessions) {
    if (!s.session_date.startsWith(prefix)) continue;
    const p = pts[Number(s.session_date.slice(5, 7)) - 1];
    if (!p) continue;
    p.pages += s.pages_read;
    p.minutes += s.duration_minutes ?? 0;
  }
  for (const b of books) {
    if (b.status !== "read" || !b.date_finished?.startsWith(prefix)) continue;
    const p = pts[Number(b.date_finished.slice(5, 7)) - 1];
    if (p) p.books += 1;
  }
  return pts;
}

export interface Insights {
  finished: number;
  avgRating: number | null;
  avgLength: number | null;
  genres: [string, number][];
  authors: [string, number][];
  sessionCount: number;
  pages: number;
  minutes: number;
  /** Pages per hour, from sessions that have a duration. Null when none do. */
  pace: number | null;
  /** All time: finished ÷ (finished + didn't finish). Null when neither exists. */
  completionRate: number | null;
  dnf: number;
  finishedAllTime: number;
}

/** Numbers for the Insights view: finished-book facts for one year, plus all-time completion. */
export function insightsFor(books: Book[], sessions: ReadingSession[], year: number): Insights {
  const prefix = `${year}-`;
  const done = books.filter((b) => b.status === "read" && b.date_finished?.startsWith(prefix));
  const rated = done.filter((b) => b.rating > 0);
  const lengths = done.filter((b) => b.pages && b.pages > 0);
  const mine = sessions.filter((s) => s.session_date.startsWith(prefix));
  const timed = mine.filter((s) => (s.duration_minutes ?? 0) > 0);
  const timedMin = timed.reduce((n, s) => n + (s.duration_minutes ?? 0), 0);
  const timedPages = timed.reduce((n, s) => n + s.pages_read, 0);
  const read = books.filter((b) => b.status === "read").length;
  const dnf = books.filter((b) => b.status === "dnf").length;
  return {
    finished: done.length,
    avgRating: rated.length ? rated.reduce((n, b) => n + b.rating, 0) / rated.length : null,
    avgLength: lengths.length ? Math.round(lengths.reduce((n, b) => n + (b.pages ?? 0), 0) / lengths.length) : null,
    genres: topCounts(done.map((b) => b.genre), 8),
    authors: authorCounts(done, 8),
    sessionCount: mine.length,
    pages: mine.reduce((n, s) => n + s.pages_read, 0),
    minutes: mine.reduce((n, s) => n + (s.duration_minutes ?? 0), 0),
    pace: timedMin > 0 ? (timedPages / timedMin) * 60 : null,
    completionRate: read + dnf > 0 ? read / (read + dnf) : null,
    dnf,
    finishedAllTime: read,
  };
}

// ───────────────────────── calendar ─────────────────────────

/** A month as weeks (Monday first); days outside the month are null. */
export function monthGrid(year: number, month0: number): (string | null)[][] {
  const first = fromUTC(Date.UTC(year, month0, 1));
  const lead = (new Date(toUTC(first)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** A year as weeks (Monday first), for a heat map; days outside the year are null. */
export function yearGrid(year: number): (string | null)[][] {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const weeks: (string | null)[][] = [];
  let monday = weekStart(first);
  while (monday <= last) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const d = addDays(monday, i);
      return d >= first && d <= last ? d : null;
    }));
    monday = addDays(monday, 7);
  }
  return weeks;
}

/** 0 (no reading) to 4, from the pages read that day compared with your busiest day that period. */
export function heatLevel(pages: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (pages <= 0 || max <= 0) return 0;
  const r = pages / max;
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1;
}
