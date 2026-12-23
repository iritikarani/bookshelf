"use client";

import { useMemo, useState } from "react";
import { formatDate, MONTH_NAMES } from "@/lib/date";
import { fmtMinutes, heatLevel, monthGrid, readingStreak, addDays, totalsByDay, yearGrid } from "@/lib/tracker";
import type { Book, ReadingSession } from "@/lib/types";
import { ChevronLeft, ChevronRight, TrashIcon } from "./Icons";

const LEVEL_BG = ["", "bg-accent/15", "bg-accent/30", "bg-accent/45", "bg-accent/60"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * The reading calendar: a month at a time, or the whole year as a heat map. Shade is pages read
 * that day; a gold ring marks a day you finished a book; a gold underline marks the days of the
 * streak you're on. Pick a day to see its sessions. Pages and minutes come only from logged sessions.
 */
export function TrackerCalendar({ sessions, books, today, onDelete }: { sessions: ReadingSession[]; books: Book[]; today: string; onDelete: (id: string) => Promise<void> }) {
  const [view, setView] = useState<"month" | "year">("month");
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)) - 1);
  const [picked, setPicked] = useState<string | null>(today);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const byDay = useMemo(() => totalsByDay(sessions), [sessions]);
  const finishedOn = useMemo(() => {
    const m = new Map<string, Book[]>();
    for (const b of books) if (b.status === "read" && b.date_finished) m.set(b.date_finished, [...(m.get(b.date_finished) ?? []), b]);
    return m;
  }, [books]);
  const streakDays = useMemo(() => {
    const days = new Set(byDay.keys());
    const { current } = readingStreak(days, today);
    const set = new Set<string>();
    let d = days.has(today) ? today : addDays(today, -1);
    for (let i = 0; i < current; i++, d = addDays(d, -1)) set.add(d);
    return set;
  }, [byDay, today]);
  const bookOf = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const weeks = view === "month" ? monthGrid(year, month) : yearGrid(year);
  const max = useMemo(() => {
    const prefix = view === "month" ? `${year}-${String(month + 1).padStart(2, "0")}` : `${year}`;
    let m = 0;
    for (const [d, t] of byDay) if (d.startsWith(prefix)) m = Math.max(m, t.pages);
    return m;
  }, [byDay, view, year, month]);

  const step = (dir: -1 | 1) => {
    if (view === "year") return setYear((y) => y + dir);
    const m = month + dir;
    if (m < 0) (setMonth(11), setYear((y) => y - 1));
    else if (m > 11) (setMonth(0), setYear((y) => y + 1));
    else setMonth(m);
  };

  const label = (d: string) => {
    const t = byDay.get(d);
    const f = finishedOn.get(d);
    return `${formatDate(d)}${t ? `: ${t.pages} pages in ${t.sessions} ${t.sessions === 1 ? "session" : "sessions"}${t.minutes ? `, ${fmtMinutes(t.minutes)}` : ""}` : ": no reading logged"}${f ? `. Finished ${f.map((b) => b.title).join(", ")}` : ""}${streakDays.has(d) ? ". Part of your current streak" : ""}`;
  };

  const cell = (d: string | null, key: string, small: boolean) => {
    if (!d) return <span key={key} aria-hidden />;
    const t = byDay.get(d);
    const lvl = heatLevel(t?.pages ?? 0, max);
    const done = finishedOn.has(d);
    const on = picked === d;
    return (
      <button
        key={key}
        type="button"
        onClick={() => setPicked(d)}
        aria-label={label(d)}
        aria-pressed={on}
        title={label(d)}
        className={`relative rounded-md border text-left transition-colors ${small ? "aspect-square" : "flex min-h-[3.25rem] flex-col justify-between p-1.5 sm:min-h-[4.25rem]"} ${LEVEL_BG[lvl]} ${on ? "border-ink" : "border-line/70 hover:border-ink-soft"} ${done ? "ring-2 ring-brand-gold" : ""} ${d === today && !on ? "border-accent" : ""}`}
      >
        {!small && (
          <>
            <span className="text-xs font-medium">{Number(d.slice(8))}</span>
            {t && <span className="num text-[11px] leading-none text-ink-soft">{t.pages}p</span>}
            {streakDays.has(d) && <span className="absolute inset-x-1.5 bottom-0.5 h-0.5 rounded-full bg-brand-gold-ink" aria-hidden />}
          </>
        )}
      </button>
    );
  };

  const daySessions = picked ? sessions.filter((s) => s.session_date === picked) : [];
  const dayFinished = picked ? (finishedOn.get(picked) ?? []) : [];

  const remove = async (id: string) => {
    setFailed(null);
    try {
      await onDelete(id);
      setConfirming(null);
    } catch {
      setFailed("Couldn’t delete that session. Try again.");
    }
  };

  return (
    <section aria-label="Reading calendar" className="card p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button type="button" className="rounded-full p-2 hover:bg-ink/5" onClick={() => step(-1)} aria-label={view === "month" ? "Previous month" : "Previous year"}>
            <ChevronLeft />
          </button>
          <h2 className="min-w-[9.5rem] text-center font-serif text-2xl" aria-live="polite">
            {view === "month" ? `${MONTH_NAMES[month]} ${year}` : year}
          </h2>
          <button type="button" className="rounded-full p-2 hover:bg-ink/5" onClick={() => step(1)} aria-label={view === "month" ? "Next month" : "Next year"}>
            <ChevronRight />
          </button>
        </div>
        <div role="radiogroup" aria-label="Calendar view" className="inline-flex gap-1 rounded-full bg-wall p-1 ring-1 ring-line/70">
          {(["month", "year"] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)} className={`pill capitalize ${view === v ? "pill-on" : ""}`}>
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === "month" ? (
        <div role="group" aria-label={`${MONTH_NAMES[month]} ${year}`}>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase tracking-wider text-ink-soft" aria-hidden>
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">{weeks.flat().map((d, i) => cell(d, `${i}`, false))}</div>
        </div>
      ) : (
        <div className="overflow-hidden" role="group" aria-label={`Reading in ${year}`}>
          <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
            {weeks.map((w, wi) => (
              <div key={wi} className="grid gap-[3px]">
                {w.map((d, di) => cell(d, `${wi}-${di}`, true))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          Less
          {LEVEL_BG.map((c, i) => (
            <span key={i} className={`h-3.5 w-3.5 rounded border border-line/70 ${c}`} aria-hidden />
          ))}
          More pages
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-line/70 ring-2 ring-brand-gold" aria-hidden /> Finished a book
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-brand-gold-ink" aria-hidden /> Current streak (month view)
        </span>
      </div>

      <div className="mt-5 border-t border-line pt-4" aria-live="polite">
        {!picked ? (
          <p className="text-sm text-ink-soft">Pick a day to see what you read.</p>
        ) : (
          <>
            <h3 className="font-serif text-xl">{formatDate(picked)}</h3>
            {daySessions.length === 0 && dayFinished.length === 0 && <p className="mt-1 text-sm text-ink-soft">No reading logged on this day.</p>}
            {dayFinished.length > 0 && (
              <p className="mt-2 text-sm">
                Finished <span className="font-medium">{dayFinished.map((b) => b.title).join(", ")}</span>
              </p>
            )}
            <ul className="mt-2 divide-y divide-line">
              {daySessions.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium">{bookOf.get(s.book_id)?.title ?? "A book"}</p>
                    <p className="text-ink-soft">
                      {s.pages_read > 0 ? <>Pages <span className="num">{s.start_page + 1}–{s.end_page}</span> ({s.pages_read})</> : "No new pages"}
                      {s.duration_minutes ? <> · {fmtMinutes(s.duration_minutes)}</> : null}
                    </p>
                    {s.note && <p className="mt-0.5 text-ink-soft">“{s.note}”</p>}
                  </div>
                  {confirming === s.id ? (
                    <span className="flex shrink-0 gap-1.5">
                      <button type="button" className="btn-danger px-3 py-1.5" onClick={() => remove(s.id)}>
                        Delete session
                      </button>
                      <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setConfirming(null)}>
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="shrink-0 rounded-full p-2 text-ink-soft hover:bg-ink/5 hover:text-danger" onClick={() => setConfirming(s.id)} aria-label={`Delete session of ${bookOf.get(s.book_id)?.title ?? "a book"}, pages ${s.start_page} to ${s.end_page}`}>
                      <TrashIcon width={18} height={18} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {daySessions.length > 0 && <p className="mt-1 text-xs text-ink-soft">Deleting a session removes it from your history. The book’s current page stays as it is.</p>}
            {failed && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {failed}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
