"use client";

import { useMemo, useState } from "react";
import { useLibrary } from "@/lib/library";
import { formatDate, todayISO } from "@/lib/date";
import { estimateFinish, fmtMinutes, goalProgress, insightsFor, monthlySeries, periodRange, readingStreak, sessionsOfBook, streakRuns, totalsByDay, valueInRange } from "@/lib/tracker";
import { clockText, useReadingTimer } from "@/lib/useReadingTimer";
import type { Book } from "@/lib/types";
import { BarChart, CountBars } from "./BarChart";
import { BookCover } from "./BookCover";
import { EmptyState, PageTitle } from "./AppNav";
import { CalendarIcon, ChartIcon, ClockIcon, PlusIcon, TargetIcon } from "./Icons";
import { LogSessionSheet } from "./LogSessionSheet";
import { formatRating } from "./StarRating";
import { progressPercent, ProgressBar } from "./ReadingProgress";
import { TrackerCalendar } from "./TrackerCalendar";
import { GOAL_DEFS, TrackerGoals } from "./TrackerGoals";

type View = "overview" | "calendar" | "goals" | "insights";
const VIEWS: { id: View; label: string; icon: typeof ChartIcon }[] = [
  { id: "overview", label: "Overview", icon: ClockIcon },
  { id: "calendar", label: "Calendar", icon: CalendarIcon },
  { id: "goals", label: "Goals", icon: TargetIcon },
  { id: "insights", label: "Insights", icon: ChartIcon },
];

const goalTitle = (period: string, metric: string) => GOAL_DEFS.find((d) => d.period === period && d.metric === metric)?.title ?? `${period} ${metric}`;

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card px-4 py-3.5">
      <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{label}</p>
      <p className="num mt-1 text-3xl leading-none">{value}</p>
      {sub && <p className="mt-1.5 text-sm text-ink-soft">{sub}</p>}
    </div>
  );
}

/**
 * Reading Tracker: organised and quiet. Overview (what you're reading, streak, goals), calendar,
 * goals and insights. Every number is worked out from your logged sessions and finished books
 * (lib/tracker.ts); nothing is invented.
 */
export function ReadingTrackerPage({ onOpen, onAdd, onNotice }: { onOpen: (b: Book) => void; onAdd: () => void; onNotice: (m: string) => void }) {
  const lib = useLibrary();
  const { books, sessions, goals, trackerReady, profile } = lib;
  const today = todayISO();
  const timer = useReadingTimer();
  const [view, setView] = useState<View>("overview");
  const [logOpen, setLogOpen] = useState(false);
  const [logBook, setLogBook] = useState<string | null>(null);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [metric, setMetric] = useState<"books" | "pages">("pages");

  const openLog = (bookId: string | null) => {
    setLogBook(bookId);
    setLogOpen(true);
  };

  const days = useMemo(() => new Set(totalsByDay(sessions).keys()), [sessions]);
  const streak = readingStreak(days, today);
  const reading = useMemo(() => books.filter((b) => b.status === "reading").sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [books]);
  const [yFrom, yTo] = periodRange("year", today);
  const finishedYear = valueInRange("books", [yFrom, yTo], sessions, books);
  const pagesYear = valueInRange("pages", [yFrom, yTo], sessions, books);
  const pagesToday = valueInRange("pages", [today, today], sessions, books);
  const progress = goalProgress(goals, profile?.reading_goal, sessions, books, today);
  const bookOf = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  // Recent sessions show one row per book per day: the day's first page to its last page.
  const recent = useMemo(() => {
    const byDay = new Map<string, { key: string; book_id: string; date: string; start: number; end: number; pages: number; minutes: number }>();
    for (const s of sessions) {
      const key = `${s.session_date}|${s.book_id}`;
      const row = byDay.get(key);
      if (row) {
        row.start = Math.min(row.start, s.start_page);
        row.end = Math.max(row.end, s.end_page);
        row.pages += s.pages_read;
        row.minutes += s.duration_minutes ?? 0;
      } else {
        byDay.set(key, { key, book_id: s.book_id, date: s.session_date, start: s.start_page, end: s.end_page, pages: s.pages_read, minutes: s.duration_minutes ?? 0 });
      }
    }
    return [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  }, [sessions]);

  const years = useMemo(() => {
    const set = new Set<number>([Number(today.slice(0, 4))]);
    for (const s of sessions) set.add(Number(s.session_date.slice(0, 4)));
    for (const b of books) if (b.status === "read" && b.date_finished) set.add(Number(b.date_finished.slice(0, 4)));
    return [...set].filter(Number.isFinite).sort((a, b) => b - a);
  }, [sessions, books, today]);
  const insights = useMemo(() => insightsFor(books, sessions, year), [books, sessions, year]);
  const series = useMemo(() => monthlySeries(sessions, books, year), [sessions, books, year]);
  const runs = useMemo(() => streakRuns(days).slice(0, 5), [days]);

  return (
    <div>
      <PageTitle title="Reading Tracker" sub="Your sessions, streaks and goals, all in one place">
        <button type="button" className="btn-primary h-11" onClick={() => openLog(reading[0]?.id ?? null)} disabled={books.length === 0}>
          <PlusIcon width={18} height={18} /> Log a session
        </button>
      </PageTitle>

      {!trackerReady && (
        <p role="status" className="card mb-5 px-4 py-3 text-sm">
          Logging sessions needs one Supabase step: run <code className="font-mono">supabase/migrations/0014_reading_tracker.sql</code> in the SQL editor. Your books and shelves aren’t affected.
        </p>
      )}

      {timer.active && (
        <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 border-accent px-4 py-3">
          <p className="text-sm">
            <span className="font-medium">{timer.running ? "Timer running" : "Timer paused"}</span> · <span className="num">{clockText(timer.elapsedMs)}</span>
            {timer.bookId && bookOf.get(timer.bookId) ? <> · {bookOf.get(timer.bookId)!.title}</> : null}
          </p>
          <button type="button" className="btn-primary px-3 py-1.5" onClick={() => openLog(timer.bookId)}>
            Finish and log
          </button>
        </div>
      )}

      <div role="tablist" aria-label="Tracker sections" className="no-scrollbar mb-6 flex gap-1 overflow-x-auto rounded-full bg-paper/70 p-1 ring-1 ring-line/70 md:inline-flex">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="tab" id={`trk-tab-${v.id}`} aria-selected={view === v.id} aria-controls="trk-panel" onClick={() => setView(v.id)} className={`pill shrink-0 ${view === v.id ? "pill-on" : ""}`}>
            <v.icon width={16} height={16} /> {v.label}
          </button>
        ))}
      </div>

      <div id="trk-panel" role="tabpanel" aria-labelledby={`trk-tab-${view}`}>
        {view === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile label={`Finished in ${today.slice(0, 4)}`} value={String(finishedYear)} sub={finishedYear === 1 ? "book" : "books"} />
              <Tile label="Pages today" value={pagesToday.toLocaleString()} sub={pagesToday === 1 ? "page read" : "pages read"} />
              <Tile label="Pages this year" value={pagesYear.toLocaleString()} sub="from logged sessions" />
              <Tile label="Current streak" value={`${streak.current}`} sub={`${streak.current === 1 ? "day" : "days"} · best ${streak.longest}`} />
            </div>

            <section aria-label="Currently reading">
              <h2 className="mb-3 font-serif text-2xl">Currently reading</h2>
              {reading.length === 0 ? (
                <EmptyState icon="📖" title="Nothing in progress" action={<button type="button" className="btn-primary" onClick={onAdd}>Add a book</button>}>
                  Log a session on any book and it moves to Reading by itself, or mark a book as Reading from your shelf.
                </EmptyState>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {reading.map((b) => {
                    const pct = progressPercent(b);
                    const est = estimateFinish(b, sessions, today);
                    const n = sessionsOfBook(sessions, b.id).length;
                    return (
                      <li key={b.id} className="card flex gap-4 p-4">
                        <button type="button" onClick={() => onOpen(b)} className="h-[96px] w-[66px] shrink-0 overflow-hidden rounded-[2px] shadow-md" aria-label={`Open ${b.title}`}>
                          <BookCover book={b} />
                        </button>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <p className="truncate font-serif text-lg leading-tight">{b.title}</p>
                          <p className="truncate text-sm text-ink-soft">{b.author}</p>
                          {pct !== null ? (
                            <>
                              <ProgressBar percent={pct} color="rgb(var(--chart-1))" className="mt-2.5" />
                              <p className="mt-1 text-sm text-ink-soft">
                                Page <span className="num">{b.current_page}</span> of <span className="num">{b.pages}</span> · <span className="num">{pct}%</span>
                              </p>
                            </>
                          ) : (
                            <p className="mt-2 text-sm text-ink-soft">{b.current_page != null ? `On page ${b.current_page}. Add the page count to see progress.` : "No page recorded yet."}</p>
                          )}
                          <p className="mt-1 text-sm text-ink-soft">
                            {est ? (
                              <>
                                At about <span className="num">{Math.round(est.pagesPerDay)}</span> pages a day you’d finish around {formatDate(est.date)}.
                              </>
                            ) : (
                              n < 2 && b.pages ? "Log a few sessions on different days for a finish estimate." : null
                            )}
                          </p>
                          <div className="mt-auto pt-3">
                            <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => openLog(b.id)}>
                              Log a session
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section aria-label="Goal progress" className="card p-4 md:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="font-serif text-2xl">Goals</h2>
                  <button type="button" className="text-sm text-accent underline underline-offset-2" onClick={() => setView("goals")}>
                    {progress.length ? "Manage" : "Set a goal"}
                  </button>
                </div>
                {progress.length === 0 ? (
                  <p className="text-sm text-ink-soft">No goals yet. Goals are optional: set a yearly book goal, a daily page goal, or none at all.</p>
                ) : (
                  <ul className="space-y-3.5">
                    {progress.map((g) => (
                      <li key={g.id}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span>{goalTitle(g.period, g.metric)}</span>
                          <span className="num text-ink-soft">
                            {g.value} / {g.target}
                            {g.done ? " ✓" : ""}
                          </span>
                        </div>
                        <ProgressBar percent={Math.round(g.ratio * 100)} color="rgb(var(--chart-1))" className="mt-1.5" />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-label="Recent sessions" className="card p-4 md:p-5">
                <h2 className="mb-3 font-serif text-2xl">Recent sessions</h2>
                {recent.length === 0 ? (
                  <p className="text-sm text-ink-soft">Nothing logged yet. Use Log a session after you read, by hand or with the timer.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {recent.map((s) => (
                      <li key={s.key} className="py-2.5 text-sm">
                        <p className="truncate font-medium">{bookOf.get(s.book_id)?.title ?? "A book"}</p>
                        <p className="text-ink-soft">
                          {formatDate(s.date)} · {s.pages === s.end - s.start ? <>pages <span className="num">{s.start}–{s.end}</span></> : <><span className="num">{s.pages}</span> pages</>}
                          {s.minutes ? <> · {fmtMinutes(s.minutes)}</> : null}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}

        {view === "calendar" && <TrackerCalendar sessions={sessions} books={books} today={today} onDelete={lib.deleteSession} />}

        {view === "goals" && (
          <TrackerGoals
            goals={goals}
            yearly={profile?.reading_goal}
            books={books}
            sessions={sessions}
            today={today}
            disabled={!trackerReady}
            onSaveGoal={lib.saveGoal}
            onSaveYearly={(n) => lib.saveProfile({ reading_goal: n })}
          />
        )}

        {view === "insights" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="trk-year" className="label !mb-0">
                  Year
                </label>
                <select id="trk-year" className="field !w-28" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div role="radiogroup" aria-label="Chart measure" className="inline-flex gap-1 rounded-full bg-paper/70 p-1 ring-1 ring-line/70">
                {(
                  [
                    ["books", "Books"],
                    ["pages", "Pages"],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} type="button" role="radio" aria-checked={metric === id} onClick={() => setMetric(id)} className={`pill ${metric === id ? "pill-on" : ""}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <section className="card p-4 md:p-6" aria-label="Month by month">
              <h2 className="mb-2 font-serif text-2xl">{metric === "books" ? "Books finished" : "Pages read"} per month, {year}</h2>
              <BarChart
                data={series.map((p) => ({ label: p.label, value: p[metric] }))}
                title={`${metric === "books" ? "Books finished" : "Pages read"} per month in ${year}`}
                unit={metric}
              />
              {metric !== "books" && <p className="mt-1 text-xs text-ink-soft">Counted from the sessions you logged; reading you didn’t log isn’t included.</p>}
            </section>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <Tile label="Finished" value={String(insights.finished)} sub={`in ${year}`} />
              <Tile label="Average rating" value={insights.avgRating !== null ? formatRating(Math.round(insights.avgRating * 10) / 10) : "–"} sub={insights.avgRating !== null ? "of finished books you rated" : "no rated books yet"} />
              <Tile label="Average length" value={insights.avgLength !== null ? `${insights.avgLength}` : "–"} sub={insights.avgLength !== null ? "pages per finished book" : "needs page counts"} />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="card p-4 md:p-5" aria-label="Genres">
                <h2 className="mb-3 font-serif text-xl">Genres you finished</h2>
                <CountBars rows={insights.genres} empty="No finished books with a genre in this year." />
              </section>
              <section className="card p-4 md:p-5" aria-label="Authors">
                <h2 className="mb-3 font-serif text-xl">Authors you finished</h2>
                <CountBars rows={insights.authors} empty="No finished books in this year." />
              </section>
              <section className="card p-4 md:p-5" aria-label="Completion">
                <h2 className="mb-3 font-serif text-xl">Finishing what you start</h2>
                {insights.completionRate === null ? (
                  <p className="text-sm text-ink-soft">Finish or set aside a book to see this.</p>
                ) : (
                  <p className="text-sm">
                    <span className="num text-2xl">{Math.round(insights.completionRate * 100)}%</span> of the books you finished or set aside, all time, you finished: <span className="num">{insights.finishedAllTime}</span> finished and <span className="num">{insights.dnf}</span> didn’t finish.
                  </p>
                )}
              </section>
              <section className="card p-4 md:p-5" aria-label="Streak history">
                <h2 className="mb-3 font-serif text-xl">Longest streaks</h2>
                {runs.length === 0 ? (
                  <p className="text-sm text-ink-soft">Log sessions on consecutive days to build a streak.</p>
                ) : (
                  <ol className="space-y-1.5 text-sm">
                    {runs.map((r) => (
                      <li key={r.start} className="flex justify-between gap-3">
                        <span>{r.length === 1 ? formatDate(r.start) : `${formatDate(r.start)} to ${formatDate(r.end)}`}</span>
                        <span className="num text-ink-soft">
                          {r.length} {r.length === 1 ? "day" : "days"}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
            <p className="text-xs text-ink-soft">
              Not shown yet: language breakdown and audiobook listening, because SelfShelf doesn’t store a book’s language or format yet. They arrive with the Collection Manager.
            </p>
          </div>
        )}
      </div>

      <LogSessionSheet
        open={logOpen}
        onClose={() => setLogOpen(false)}
        books={books}
        sessions={sessions}
        initialBookId={logBook}
        timer={timer}
        onSave={lib.logSession}
        onSaved={onNotice}
      />
    </div>
  );
}
