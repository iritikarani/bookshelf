"use client";

import { useMemo, useState } from "react";
import { formatDate } from "@/lib/date";
import { readingSummary, relatedBooks } from "@/lib/bookDetail";
import { detailsOf } from "@/lib/journal";
import { useLibrary } from "@/lib/library";
import { fmtMinutes } from "@/lib/tracker";
import type { Book } from "@/lib/types";
import { BookCover } from "./BookCover";
import { BookNotesPanel, ReviewDetailsForm, ReviewDetailsSummary } from "./JournalNotes";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="num text-xl leading-none">{value}</dd>
      <dt className="mt-1 text-[11px] uppercase tracking-wider text-ink-soft">{label}</dt>
    </div>
  );
}

/**
 * The owner's workspace under a book: reading history from logged sessions, the private review
 * details and notes, and other books from the same library. Rendered only for your own books
 * (never on a public shelf, never for example books), so nothing private can leak through it.
 */
export function BookWorkspace({ book, onOpenBook }: { book: Book; onOpenBook: (b: Book) => void }) {
  const lib = useLibrary();
  const [editingDetails, setEditingDetails] = useState(false);
  const summary = useMemo(() => readingSummary(book, lib.sessions), [book, lib.sessions]);
  const related = useMemo(() => relatedBooks(book, lib.books), [book, lib.books]);
  const details = detailsOf(book.id, lib.reviewDetails);

  return (
    <div className="mt-6 space-y-6">
      <section aria-labelledby={`bh-${book.id}`}>
        <h3 id={`bh-${book.id}`} className="label">
          Reading history
        </h3>
        {summary.sessions === 0 ? (
          <p className="text-sm text-ink-soft">
            {lib.trackerReady ? "No reading sessions logged for this book yet. Log one from the Tracker." : "Reading sessions need one Supabase step first (migration 0014)."}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-3">
              <Stat label={summary.sessions === 1 ? "Session" : "Sessions"} value={String(summary.sessions)} />
              <Stat label="Pages logged" value={summary.pages.toLocaleString()} />
              <Stat label="Time logged" value={summary.minutes ? fmtMinutes(summary.minutes) : "—"} />
            </dl>
            <p className="mt-2 text-sm text-ink-soft">
              {summary.firstDate && summary.lastDate && (summary.firstDate === summary.lastDate ? `On ${formatDate(summary.firstDate)}` : `${formatDate(summary.firstDate)} to ${formatDate(summary.lastDate)}`)}
              {summary.daysToFinish ? ` · finished in ${summary.daysToFinish} ${summary.daysToFinish === 1 ? "day" : "days"}` : ""}
              {summary.pagesPerHour ? ` · about ${summary.pagesPerHour} pages an hour` : ""}
            </p>
            <ul className="mt-2 divide-y divide-line/60 text-sm">
              {summary.recent.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-x-3 py-1.5">
                  <span>{formatDate(s.session_date)}</span>
                  <span className="num text-ink-soft">
                    pp. {s.start_page}–{s.end_page}
                    {s.duration_minutes ? ` · ${fmtMinutes(s.duration_minutes)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            {summary.sessions > summary.recent.length && <p className="mt-1 text-xs text-ink-soft">Showing the latest {summary.recent.length} of {summary.sessions}.</p>}
          </>
        )}
      </section>

      <section aria-labelledby={`rd-h-${book.id}`}>
        <div className="flex items-baseline justify-between gap-3">
          <h3 id={`rd-h-${book.id}`} className="label !mb-0">
            Review details
          </h3>
          {lib.journalReady && !editingDetails && (
            <button type="button" className="text-sm text-accent underline" onClick={() => setEditingDetails(true)}>
              {details ? "Edit" : "Add"}
            </button>
          )}
        </div>
        {editingDetails ? (
          <ReviewDetailsForm book={book} details={details} onDone={() => setEditingDetails(false)} />
        ) : details ? (
          <ReviewDetailsSummary details={details} />
        ) : (
          <p className="mt-2 text-sm text-ink-soft">{lib.journalReady ? "What you loved, what didn’t work, and whether you’d recommend or reread it. Private." : "Needs one Supabase step first (migration 0017)."}</p>
        )}
      </section>

      <BookNotesPanel book={book} />

      {related.length > 0 && (
        <section aria-labelledby={`rb-${book.id}`}>
          <h3 id={`rb-${book.id}`} className="label">
            More from your library
          </h3>
          <ul className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {related.map(({ book: b, why }) => (
              <li key={b.id} className="w-[72px] shrink-0">
                <button type="button" onClick={() => onOpenBook(b)} className="block w-full text-left" aria-label={`Open ${b.title}`}>
                  <span className="block aspect-[2/3] overflow-hidden rounded-[2px] shadow transition hover:-translate-y-0.5">
                    <BookCover book={b} />
                  </span>
                  <span className="mt-1 block line-clamp-2 text-[11px] leading-tight">{b.title}</span>
                  <span className="block text-[10px] text-ink-soft">{why === "author" ? "Same author" : "Same genre"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
