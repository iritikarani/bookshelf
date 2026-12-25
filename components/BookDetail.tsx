"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/lib/date";
import type { Book, BookDisplay, Quote, ReadStatus, Shelf } from "@/lib/types";
import { BookWorkspace } from "./BookWorkspace";
import { BookDates, BookNotes, BookQuotes, BookTags, type BookPatch } from "./BookJournal";
import { DISPLAY_OPTIONS, PoseIcon } from "./BookSpine";
import { useCoverColor } from "@/lib/useCoverColor";
import { BookCover } from "./BookCover";
import { ChevronLeft, ChevronRight, PencilIcon, TrashIcon } from "./Icons";
import { MARKS, MarkChips, MarkPicker } from "./Marks";
import { ReadingProgress } from "./ReadingProgress";
import { Sheet } from "./Sheet";
import { StarDisplay, StarInput } from "./StarRating";

interface BookDetailProps {
  book: Book | null;
  shelves: Shelf[];
  /** The book's spot among everything on its shelf, for the ← → controls. */
  index: number;
  shelfSize: number;
  onClose: () => void;
  onEdit?: (book: Book) => void;
  onMove?: (book: Book, shelfId: string) => void;
  onNudge?: (book: Book, dir: -1 | 1) => void;
  onDisplay?: (book: Book, display: BookDisplay) => void;
  onMarks?: (book: Book, patch: { favourite?: boolean; status?: ReadStatus }) => void;
  onRate?: (book: Book, rating: number) => void;
  onProgress?: (book: Book, patch: { current_page: number | null; pages: number | null }) => void;
  onRemove?: (book: Book) => Promise<void>;
  /** Every collection on the shelf, offered as one-tap "add to" choices. */
  collections?: string[];
  /** Save journal details: dates, tags, notes, quotes. */
  onUpdate?: (book: Book, patch: BookPatch) => void;
  /** Share one saved quote as an image. */
  onShareQuote?: (book: Book, quote: Quote) => void;
  /** Open another book from "More from your library". */
  onOpenBook?: (book: Book) => void;
  ownerName?: string | null;
  readOnly?: boolean;
  example?: boolean;
}

/** Opening a book: a two-page spread. Left page is the book itself, right page is your journal. */
export function BookDetail(props: BookDetailProps) {
  const { book, shelves, index, shelfSize, onClose, onEdit, onMove, onNudge, onDisplay, onMarks, onRate, onProgress, onRemove, onUpdate, onShareQuote, onOpenBook, ownerName, readOnly, example, collections } = props;
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const color = useCoverColor(book);

  useEffect(() => setConfirming(false), [book?.id]);

  if (!book) return null;
  const shelf = shelves.find((s) => s.id === book.shelf_id);
  const meta = [book.year_published, book.pages ? `${book.pages} pages` : null, book.genre].filter(Boolean);
  const canEdit = !readOnly && !example;
  const finished = book.status === "read";
  const save = canEdit && onUpdate ? (patch: BookPatch) => onUpdate(book, patch) : undefined;
  const hasJournal = Boolean(book.what_i_liked?.trim() || book.favourite_line?.trim() || book.quotes?.length);

  return (
    <Sheet
      open
      onClose={onClose}
      title={book.title}
      variant="book"
      hideTitle
      className="book-paper"
      // The front cover swings open over the pages, then gets out of the way.
      overlay={
        <div key={`cover-${book.id}`} className="book-swing" aria-hidden>
          <div className="book-swing-cover">
            <CoverDesign />
          </div>
        </div>
      }
    >
      <article className="grid md:min-h-[560px] md:grid-cols-2">
        {/* ── Left page: the book ── */}
        <section className="relative flex flex-col bg-paper px-6 pb-8 pt-8 md:px-9 md:shadow-[inset_-28px_0_30px_-26px_rgba(0,0,0,0.22)]">
          <div className="flex gap-5 md:flex-col md:items-center md:text-center">
            <div className="w-28 shrink-0 md:w-40">
              <div className="aspect-[2/3] overflow-hidden rounded-[3px] shadow-[0_14px_26px_-10px_rgba(0,0,0,0.55)]">
                <BookCover book={book} size="L" />
              </div>
            </div>
            <div className="min-w-0 md:mt-1">
              <h2 className="font-serif text-2xl leading-tight md:text-3xl">{book.title}</h2>
              {book.author && <p className="mt-1 text-ink-soft">{book.author}</p>}
              {meta.length > 0 && <p className="mt-2 font-mono text-xs text-ink-soft">{meta.join(" · ")}</p>}
              <MarkChips book={book} className="mt-3 md:justify-center" />
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-line/80 bg-wall/40 p-4 text-center">
            {finished ? (
              <>
                <p className="label !mb-2">My rating</p>
                {canEdit ? (
                  <div className="flex justify-center">
                    <StarInput value={book.rating} onChange={(r) => onRate?.(book, r)} />
                  </div>
                ) : book.rating ? (
                  <StarDisplay rating={book.rating} size={24} />
                ) : (
                  <p className="text-sm text-ink-soft">Not rated</p>
                )}
                {save ? (
                  <BookDates book={book} onSave={save} />
                ) : (
                  book.date_finished && (
                    <p className="mt-2 text-sm">
                      Finished <span className="font-mono">{formatDate(book.date_finished)}</span>
                    </p>
                  )
                )}
              </>
            ) : (
              <>
                <p className="font-serif text-lg" style={{ color: MARKS[book.status === "read" ? "to_read" : book.status].color }}>
                  {book.status === "reading" ? "📖 Reading it now" : book.status === "dnf" ? "⏸ Didn’t finish" : "🔖 Want to read"}
                </p>
                {book.status === "reading" && (
                  <ReadingProgress book={book} color={MARKS.reading.color} onSave={canEdit && onProgress ? (patch) => onProgress(book, patch) : undefined} />
                )}
                {book.status !== "to_read" && <BookDates book={book} onSave={save} />}
              </>
            )}
          </div>

          {book.short_description?.trim() && (
            <section className="mt-6">
              <h3 className="label">About the book</h3>
              <p className="text-sm leading-relaxed text-ink-soft">{book.short_description}</p>
            </section>
          )}

          <BookTags book={book} onSave={save} allTags={collections} />

          {/* On phones the bookplate moves to the very end, after the journal */}
          <div className="mt-auto hidden pt-8 md:block">
            <Bookplate owner={ownerName} date={finished ? book.date_finished : null} status={book.status} />
          </div>
        </section>

        {/* ── Right page: the journal (turns in like a page as the book opens) ── */}
        <section
          key={`journal-${book.id}`}
          className="page-turn relative flex flex-col border-t border-line bg-paper px-6 pb-8 pt-8 md:border-l md:border-t-0 md:px-9 md:shadow-[inset_28px_0_30px_-26px_rgba(0,0,0,0.22)]"
          style={{ backgroundImage: "repeating-linear-gradient(180deg, transparent 0 31px, rgb(var(--line) / 0.55) 31px 32px)", backgroundPositionY: "18px" }}
        >
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-ink-soft">My journal</p>

          <BookNotes book={book} onSave={save} />
          <BookQuotes book={book} color={color} onSave={save} onShare={onShareQuote ? (q) => onShareQuote(book, q) : undefined} />

          {!hasJournal && !save && <p className="mt-5 font-serif text-lg italic leading-8 text-ink-soft">Nothing written yet.</p>}

          {canEdit && onOpenBook && <BookWorkspace book={book} onOpenBook={onOpenBook} />}

          {canEdit && (
            <div className="mt-auto space-y-5 pt-8">
              <fieldset className="rounded-xl bg-paper/90 p-1">
                <legend className="label">Reading status</legend>
                <MarkPicker
                  favourite={book.favourite}
                  status={book.status}
                  onFavourite={(favourite) => onMarks?.(book, { favourite })}
                  onStatus={(status) => onMarks?.(book, { status })}
                />
              </fieldset>

              <fieldset className="rounded-xl bg-paper/90 p-1">
                <legend className="label">On the shelf</legend>
                <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Show on the shelf as">
                  {DISPLAY_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      role="radio"
                      aria-checked={book.display === d.id}
                      onClick={() => onDisplay?.(book, d.id)}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${book.display === d.id ? "border-accent bg-accent text-accent-ink" : "border-line text-ink-soft hover:text-ink"}`}
                    >
                      <PoseIcon pose={d.id} />
                      {d.name}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <select className="field flex-1" aria-label="Move to shelf" value={book.shelf_id} onChange={(e) => onMove?.(book, e.target.value)}>
                    {shelves.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <button type="button" className="btn-ghost px-3" aria-label="Move left on shelf" disabled={index <= 0} onClick={() => onNudge?.(book, -1)}>
                    <ChevronLeft />
                  </button>
                  <button type="button" className="btn-ghost px-3" aria-label="Move right on shelf" disabled={index >= shelfSize - 1} onClick={() => onNudge?.(book, 1)}>
                    <ChevronRight />
                  </button>
                </div>
                <p className="mt-1 font-mono text-xs text-ink-soft">
                  Spot {index + 1} of {shelfSize} on {shelf?.name}
                </p>
              </fieldset>

              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <button type="button" className="btn-ghost bg-paper" onClick={() => onEdit?.(book)}>
                  <PencilIcon width={16} height={16} /> Edit
                </button>
                {!confirming && (
                  <button type="button" className="btn-ghost bg-paper text-danger" onClick={() => setConfirming(true)}>
                    <TrashIcon width={16} height={16} /> Remove
                  </button>
                )}
              </div>

              {confirming && (
                <div role="alertdialog" aria-label="Remove this book?" className="rounded-xl border border-danger/40 bg-paper p-4">
                  <p className="font-medium">Remove this book?</p>
                  <p className="mt-1 text-sm text-ink-soft">Your journal entry for it will be deleted too.</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={removing}
                      onClick={async () => {
                        setRemoving(true);
                        try {
                          await onRemove?.(book);
                          onClose();
                        } finally {
                          setRemoving(false);
                        }
                      }}
                    >
                      {removing ? "Removing…" : "Remove"}
                    </button>
                    <button type="button" className="btn-ghost" autoFocus onClick={() => setConfirming(false)}>
                      Keep it
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="pt-10 md:hidden">
            <Bookplate owner={ownerName} date={finished ? book.date_finished : null} status={book.status} />
          </div>
          {example && (
            <p className="mt-6 rounded-lg md:mt-auto bg-paper p-3 text-sm text-ink-soft ring-1 ring-line">This is an example book. It disappears when you add your first one.</p>
          )}
        </section>
      </article>
    </Sheet>
  );
}

function Bookplate({ owner, date, status }: { owner?: string | null; date: string | null; status: ReadStatus }) {
  const line = date ? `Read ${formatDate(date)}` : status === "reading" ? "Reading now" : status === "to_read" ? "To be read" : status === "dnf" ? "Set aside" : "Read";
  return (
    <div className="flex justify-center" aria-label={`Ex libris${owner ? ` ${owner}` : ""}, ${line}`} role="img">
      <div className="-rotate-2 rounded-sm border-2 border-accent/70 p-1 text-accent opacity-90">
        <div className="flex min-w-[200px] flex-col items-center border border-dashed border-accent/60 px-6 py-3">
          <span className="text-[11px] tracking-[0.4em]">✦ ✦ ✦</span>
          <span className="font-serif text-2xl tracking-[0.25em]">EX LIBRIS</span>
          {owner && <span className="mt-0.5 font-serif text-sm italic">{owner}</span>}
          <span className="mt-1 font-mono text-xs uppercase tracking-widest">{line}</span>
        </div>
      </div>
    </div>
  );
}

/** The tooled design on the front of the binding, in the room's metal colour. */
function CoverDesign() {
  const corner = "M14 46V24q0-10 10-10h22M20 40c0-12 8-20 20-20M24 24c8 0 12 4 12 12-8 0-12-4-12-12z";
  return (
    <svg className="book-swing-design" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid meet" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <rect x="6" y="6" width="188" height="288" rx="6" strokeWidth="2.4" />
      <rect x="12" y="12" width="176" height="276" rx="4" />
      <path d={corner} />
      <path d={corner} transform="matrix(-1 0 0 1 200 0)" />
      <path d={corner} transform="matrix(1 0 0 -1 0 300)" />
      <path d={corner} transform="matrix(-1 0 0 -1 200 300)" />
      {/* a medallion holding an open book */}
      <circle cx="100" cy="150" r="46" />
      <circle cx="100" cy="150" r="40" strokeDasharray="1 5" strokeWidth="2.4" />
      <path d="M100 138c-8-7-18-8-27-5v30c9-3 19-2 27 5 8-7 18-8 27-5v-30c-9-3-19-2-27 5zM100 138v30M80 142q8-1 13 3M80 150q8-1 13 3M120 142q-8-1-13 3M120 150q-8-1-13 3" />
      {/* vines above and below */}
      {[1, -1].map((dir) => (
        <g key={dir} transform={`translate(100 ${150 - dir * 74}) scale(1 ${dir})`}>
          <path d="M0 24V-4M0 12C-14 12-22 4-34 6-40 7-42 14-36 15M0 12C14 12 22 4 34 6 40 7 42 14 36 15" />
          <path d="M0 2c-8-2-10-8-9-12 6 1 9 5 9 12zM0 2c8-2 10-8 9-12-6 1-9 5-9 12z" />
          <path d="M0 -26l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="currentColor" stroke="none" />
        </g>
      ))}
    </svg>
  );
}
