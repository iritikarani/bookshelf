"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { formatDate, todayISO } from "@/lib/date";
import { NOTE_MAX, onThisDay, RECOMMEND_LABEL, REREAD_LABEL, VERDICTS, yearsAgoText, filterNotes, sortNotes } from "@/lib/journal";
import { useLibrary } from "@/lib/library";
import type { Book, BookNote, ReviewDetails, Verdict } from "@/lib/types";
import { EmptyState } from "./AppNav";
import { PencilIcon, TrashIcon } from "./Icons";

const digits = (s: string) => s.replace(/\D/g, "").slice(0, 6);

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
      {text}
    </p>
  ) : null;
}

/** Always-visible reminder of what stays private. */
export function PrivacyNote({ children }: { children: ReactNode }) {
  return (
    <p className="mb-5 flex items-start gap-2 rounded-xl bg-ink/5 px-3.5 py-2.5 text-sm text-ink-soft">
      <span aria-hidden>🔒</span>
      <span>{children}</span>
    </p>
  );
}

// ───────────── notes ─────────────

function NoteForm({ books, note, defaultBook, onDone }: { books: Book[]; note: BookNote | null; defaultBook: string; onDone: () => void }) {
  const lib = useLibrary();
  const [bookId, setBookId] = useState(note?.book_id ?? (defaultBook || books[0]?.id) ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const [chapter, setChapter] = useState(note?.chapter ?? "");
  const [page, setPage] = useState(note?.page != null ? String(note.page) : "");
  const [spoiler, setSpoiler] = useState(note?.spoiler ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await lib.saveNote({ id: note?.id, book_id: bookId, body, chapter: chapter || null, page: page ? parseInt(page, 10) : null, spoiler });
    setBusy(false);
    if (problem) return setError(problem);
    onDone();
  };

  return (
    <form onSubmit={submit} className="mb-6 animate-fade-in space-y-3 rounded-2xl bg-paper p-4 ring-1 ring-line/70 md:p-5" noValidate>
      <p className="font-serif text-xl">{note ? "Edit note" : "New note"}</p>
      <label className="block text-sm">
        <span className="label">About</span>
        <select className="field" value={bookId} onChange={(e) => setBookId(e.target.value)} disabled={Boolean(note)}>
          {books.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
              {b.author ? ` · ${b.author}` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="label">Your note</span>
        <textarea autoFocus rows={5} maxLength={NOTE_MAX} className="field resize-y font-book text-[17px] leading-snug" placeholder="A thought, a question, a reaction, what you noticed…" value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_8rem]">
        <input aria-label="Chapter (optional)" maxLength={60} className="field" placeholder="Chapter (optional)" value={chapter} onChange={(e) => setChapter(e.target.value)} />
        <input aria-label="Page (optional)" inputMode="numeric" className="field num" placeholder="Page" value={page} onChange={(e) => setPage(digits(e.target.value))} />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} />
        <span>
          Contains spoilers
          <span className="block text-ink-soft">It stays hidden in your journal until you choose to show it.</span>
        </span>
      </label>
      <ErrorLine text={error} />
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save note"}
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NoteCard({ note, book, shown, onToggle, onEdit, editable, onOpen }: { note: BookNote; book: Book; shown: boolean; onToggle: () => void; onEdit: () => void; editable: boolean; onOpen?: () => void }) {
  const lib = useLibrary();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = note.spoiler && !shown;
  const where = [note.chapter, note.page ? `p. ${note.page}` : null].filter(Boolean).join(" · ");
  return (
    <li className="rounded-2xl bg-paper p-4 ring-1 ring-line/70">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        {onOpen ? (
          <button type="button" onClick={onOpen} className="text-left font-medium hover:underline">
            {book.title}
          </button>
        ) : (
          <span />
        )}
        <span className="text-xs text-ink-soft">{formatDate(note.created_at.slice(0, 10))}</span>
      </div>
      {where && <p className="text-xs text-ink-soft">{where}</p>}
      {hidden ? (
        <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-ink/5 px-3 py-3 text-sm">
          <span aria-hidden>🙈</span>
          <span className="flex-1 text-ink-soft">This note contains spoilers.</span>
          <button type="button" className="btn-ghost px-3 py-1.5" onClick={onToggle}>
            Show
          </button>
        </div>
      ) : (
        <>
          <p className="mt-2 whitespace-pre-line font-book text-[17px] leading-snug">{note.body}</p>
          {note.spoiler && (
            <button type="button" className="mt-1 text-xs text-ink-soft underline" onClick={onToggle}>
              Hide spoiler
            </button>
          )}
        </>
      )}
      {editable && (
        <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
          <button type="button" className="flex items-center gap-1 rounded-full px-2 py-1 text-ink-soft hover:bg-ink/5 hover:text-ink" onClick={onEdit}>
            <PencilIcon width={13} height={13} /> Edit
          </button>
          {confirm ? (
            <span className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-full px-2 py-1 font-medium text-danger hover:bg-danger/10"
                onClick={async () => {
                  const problem = await lib.deleteNote(note.id);
                  if (problem) setError(problem);
                }}
              >
                Delete note
              </button>
              <button type="button" className="rounded-full px-2 py-1 text-ink-soft hover:bg-ink/5" onClick={() => setConfirm(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className="flex items-center gap-1 rounded-full px-2 py-1 text-ink-soft hover:bg-ink/5 hover:text-danger" onClick={() => setConfirm(true)}>
              <TrashIcon width={13} height={13} /> Delete
            </button>
          )}
          {error && (
            <span role="alert" className="text-danger">
              {error}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

/** My notes: free-form notes by book, chapter and page, with spoiler protection. Always private. */
export function NotesView({
  books,
  q,
  bookId,
  order,
  editable,
  adding,
  onDoneAdding,
  onOpen,
  onClear,
  filtering,
}: {
  books: Book[];
  q: string;
  bookId: string;
  order: "newest" | "oldest";
  editable: boolean;
  adding: boolean;
  onDoneAdding: () => void;
  onOpen: (b: Book) => void;
  onClear: () => void;
  filtering: boolean;
}) {
  const lib = useLibrary();
  const [editing, setEditing] = useState<string | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const [spoilersOnly, setSpoilersOnly] = useState(false);
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const mine = useMemo(() => lib.notes.filter((n) => byId.has(n.book_id)), [lib.notes, byId]);
  const list = useMemo(() => sortNotes(filterNotes(mine, books, { q, bookId, spoilersOnly }), order), [mine, books, q, bookId, spoilersOnly, order]);
  const sorted = useMemo(() => [...books].sort((a, b) => a.title.localeCompare(b.title)), [books]);
  const toggle = (id: string) =>
    setShown((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div>
      <PrivacyNote>Notes are private. They never appear on your public shelf or profile, even when your shelf and journal are shared.</PrivacyNote>
      {!lib.journalReady && (
        <div role="status" className="card mb-5 border-l-4 border-l-accent px-4 py-3 text-sm">
          <p className="font-semibold">One Supabase step needed</p>
          <p className="mt-1 text-ink-soft">Run <code>supabase/migrations/0017_journal.sql</code> in the Supabase SQL editor, then reload, to save notes and review details.</p>
        </div>
      )}
      {adding && editable && lib.journalReady && <NoteForm books={sorted} note={null} defaultBook={bookId} onDone={onDoneAdding} />}
      {mine.some((n) => n.spoiler) && (
        <label className="mb-4 inline-flex items-center gap-2.5 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={spoilersOnly} onChange={(e) => setSpoilersOnly(e.target.checked)} /> Only notes with spoilers
        </label>
      )}
      {list.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((n) => {
            const book = byId.get(n.book_id) as Book;
            return editing === n.id ? (
              <li key={n.id} className="md:col-span-2">
                <NoteForm books={sorted} note={n} defaultBook="" onDone={() => setEditing(null)} />
              </li>
            ) : (
              <NoteCard key={n.id} note={n} book={book} shown={shown.has(n.id)} onToggle={() => toggle(n.id)} onEdit={() => setEditing(n.id)} editable={editable && lib.journalReady} onOpen={() => onOpen(book)} />
            );
          })}
        </ul>
      ) : filtering || spoilersOnly ? (
        <div className="rounded-2xl border border-dashed border-ink-soft/30 px-4 py-10 text-center">
          <p className="font-serif text-2xl">Nothing matches</p>
          <p className="mt-1 text-ink-soft">Try another word, or clear the filters.</p>
          <button type="button" className="btn-ghost mt-4" onClick={() => (setSpoilersOnly(false), onClear())}>
            Show everything
          </button>
        </div>
      ) : (
        <EmptyState icon="📝" title="No notes yet.">
          {editable ? "Jot down what you notice while you read: a chapter reaction, a question, a page you want to come back to." : "Notes you write on your own books appear here."}
        </EmptyState>
      )}
    </div>
  );
}

/** The notes for one book, with a form to add more. Used on the book page. Private. */
export function BookNotesPanel({ book }: { book: Book }) {
  const lib = useLibrary();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const mine = useMemo(() => sortNotes(lib.notes.filter((n) => n.book_id === book.id), "newest"), [lib.notes, book.id]);
  const toggle = (id: string) =>
    setShown((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <section aria-labelledby={`bn-${book.id}`} className="mt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`bn-${book.id}`} className="label !mb-0">
          Private notes
        </h3>
        {lib.journalReady && !adding && (
          <button type="button" className="text-sm text-accent underline" onClick={() => setAdding(true)}>
            Add a note
          </button>
        )}
      </div>
      {!lib.journalReady && <p className="mt-2 text-sm text-ink-soft">Notes need one Supabase step first (migration 0017).</p>}
      {adding && <div className="mt-3"><NoteForm books={[book]} note={null} defaultBook={book.id} onDone={() => setAdding(false)} /></div>}
      {mine.length === 0 && !adding && lib.journalReady && <p className="mt-2 text-sm text-ink-soft">No notes yet. They stay private, even on a public shelf.</p>}
      <ul className="mt-3 space-y-3">
        {mine.map((n) =>
          editing === n.id ? (
            <li key={n.id}>
              <NoteForm books={[book]} note={n} defaultBook="" onDone={() => setEditing(null)} />
            </li>
          ) : (
            <NoteCard key={n.id} note={n} book={book} shown={shown.has(n.id)} onToggle={() => toggle(n.id)} onEdit={() => setEditing(n.id)} editable={lib.journalReady} />
          ),
        )}
      </ul>
    </section>
  );
}

// ───────────── review details ─────────────

const verdictOptions = (labels: Record<Verdict, string>) =>
  VERDICTS.map((v) => (
    <option key={v} value={v}>
      {labels[v]}
    </option>
  ));

/** The parts of a review beyond the stars: what you loved, what didn't work, would you recommend or reread. Private. */
export function ReviewDetailsForm({ book, details, onDone }: { book: Book; details: ReviewDetails | undefined; onDone: () => void }) {
  const lib = useLibrary();
  const [aspects, setAspects] = useState(details?.favourite_aspects ?? "");
  const [dislikes, setDislikes] = useState(details?.dislikes ?? "");
  const [recommend, setRecommend] = useState<Verdict | "">(details?.recommend ?? "");
  const [reread, setReread] = useState<Verdict | "">(details?.reread ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = `rd-${book.id}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await lib.saveReviewDetails(book.id, { favourite_aspects: aspects, dislikes, recommend: recommend || null, reread: reread || null });
    setBusy(false);
    if (problem) return setError(problem);
    onDone();
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
      <label htmlFor={`${id}-a`} className="block text-sm">
        <span className="label">What I loved</span>
        <textarea id={`${id}-a`} rows={2} maxLength={1000} className="field resize-y" value={aspects} onChange={(e) => setAspects(e.target.value)} />
      </label>
      <label htmlFor={`${id}-d`} className="block text-sm">
        <span className="label">What didn’t work for me</span>
        <textarea id={`${id}-d`} rows={2} maxLength={1000} className="field resize-y" value={dislikes} onChange={(e) => setDislikes(e.target.value)} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={`${id}-r`} className="block text-sm">
          <span className="label">Recommend it?</span>
          <select id={`${id}-r`} className="field" value={recommend} onChange={(e) => setRecommend(e.target.value as Verdict | "")}>
            <option value="">Not decided</option>
            {verdictOptions(RECOMMEND_LABEL)}
          </select>
        </label>
        <label htmlFor={`${id}-rr`} className="block text-sm">
          <span className="label">Read it again?</span>
          <select id={`${id}-rr`} className="field" value={reread} onChange={(e) => setReread(e.target.value as Verdict | "")}>
            <option value="">Not decided</option>
            {verdictOptions(REREAD_LABEL)}
          </select>
        </label>
      </div>
      <p className="text-xs text-ink-soft">These details are private. Only your written review can be shared, and only if you turn on “share my journal” in Settings.</p>
      <ErrorLine text={error} />
      <div className="flex gap-2">
        <button type="submit" className="btn-primary px-3 py-1.5" disabled={busy}>
          {busy ? "Saving…" : "Save details"}
        </button>
        <button type="button" className="btn-ghost px-3 py-1.5" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** A read-only summary of a book's review details. */
export function ReviewDetailsSummary({ details }: { details: ReviewDetails }) {
  const rows: [string, string][] = [];
  if (details.favourite_aspects) rows.push(["Loved", details.favourite_aspects]);
  if (details.dislikes) rows.push(["Didn’t work", details.dislikes]);
  const chips = [details.recommend ? RECOMMEND_LABEL[details.recommend] : null, details.reread ? REREAD_LABEL[details.reread] : null].filter(Boolean) as string[];
  return (
    <div className="mt-3 space-y-1.5 border-t border-line/60 pt-3 text-sm">
      {rows.map(([k, v]) => (
        <p key={k}>
          <span className="font-medium">{k}: </span>
          <span className="whitespace-pre-line text-ink-soft">{v}</span>
        </p>
      ))}
      {chips.length > 0 && (
        <p className="flex flex-wrap gap-1.5 pt-0.5">
          {chips.map((c) => (
            <span key={c} className="pill text-xs">
              {c}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

// ───────────── on this day ─────────────

const KIND_ICON = { finished: "🏁", started: "📖", memory: "❝", note: "📝", session: "⏱️" } as const;

/** Memories, notes, finished books and reading sessions from this date in earlier years. Hidden when there are none. */
export function OnThisDay({ books, onOpen }: { books: Book[]; onOpen: (b: Book) => void }) {
  const lib = useLibrary();
  const today = todayISO();
  const items = useMemo(() => onThisDay(today, books, lib.notes, lib.sessions), [today, books, lib.notes, lib.sessions]);
  if (!items.length) return null;
  return (
    <section aria-labelledby="otd" className="mb-6 rounded-2xl bg-paper/80 p-4 ring-1 ring-line/70 md:p-5">
      <h2 id="otd" className="font-serif text-xl">
        On this day in your reading life
      </h2>
      <ul className="mt-3 divide-y divide-line/60">
        {items.slice(0, 6).map((i) => (
          <li key={i.id} className="flex gap-3 py-2.5">
            <span aria-hidden className="w-6 shrink-0 text-center">
              {KIND_ICON[i.kind]}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-soft">
                {yearsAgoText(i.yearsAgo)} · {formatDate(i.date)}
              </p>
              <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpen(i.book)}>
                {i.book.title}
              </button>
              <p className={`text-sm text-ink-soft ${i.kind === "memory" || i.kind === "note" ? "line-clamp-2 font-book" : ""}`}>{i.text}</p>
            </div>
          </li>
        ))}
      </ul>
      {items.length > 6 && <p className="mt-2 text-xs text-ink-soft">and {items.length - 6} more</p>}
    </section>
  );
}

