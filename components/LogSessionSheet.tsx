"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { todayISO } from "@/lib/date";
import { validateSession, type SessionInput } from "@/lib/tracker";
import type { Book, ReadingSession } from "@/lib/types";
import { Sheet } from "./Sheet";

const digits = (s: string) => s.replace(/\D/g, "").slice(0, 6);
const toInt = (s: string): number | null => (s.trim() === "" ? null : parseInt(s, 10));

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

const ORDER: Record<Book["status"], number> = { reading: 0, to_read: 1, dnf: 2, read: 3 };

/**
 * Log a reading session by hand. One save moves the book too (its page, its
 * status and start date), so there's no second place to update. Nothing is saved with a bad page
 * range, a future date or a session that was already logged.
 */
export function LogSessionSheet({
  open,
  onClose,
  books,
  sessions,
  initialBookId,
  onSave,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  books: Book[];
  sessions: ReadingSession[];
  initialBookId: string | null;
  onSave: (input: SessionInput, finished: boolean, clientId: string) => Promise<string | null>;
  onSaved: (message: string) => void;
}) {
  const today = todayISO();
  const sorted = useMemo(() => [...books].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.title.localeCompare(b.title)), [books]);
  const [bookId, setBookId] = useState("");
  const [date, setDate] = useState(today);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [note, setNote] = useState("");
  const [finished, setFinished] = useState(false);
  const [finishedTouched, setFinishedTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientId, setClientId] = useState(newId);

  const pickBook = (id: string) => {
    setBookId(id);
    const b = books.find((x) => x.id === id);
    // Pick up where you left off.
    setStart(b?.status === "read" ? "0" : String(Math.max(b?.current_page ?? 0, ...sessions.filter((s) => s.book_id === id).map((s) => s.end_page))));
    setEnd("");
    setFinished(false);
    setFinishedTouched(false);
    setError(null);
  };

  // Each time the sheet opens: a fresh form (and a fresh duplicate-protection id).
  useEffect(() => {
    if (!open) return;
    setClientId(newId());
    setDate(todayISO());
    setNote("");
    setError(null);
    setBusy(false);
    const first = initialBookId ?? sorted[0]?.id ?? "";
    pickBook(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const book = books.find((b) => b.id === bookId);
  const endN = toInt(end);
  // Reaching the last page suggests "finished", but it stays the reader's choice.
  const suggestFinish = Boolean(book && book.status !== "read" && book.pages && endN === book.pages);
  const finishChecked = finishedTouched ? finished : suggestFinish;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const input: SessionInput = { book_id: bookId, session_date: date, start_page: toInt(start), end_page: endN, duration_minutes: null, note };
    const problem = validateSession(input, book, sessions, todayISO());
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const result = await onSave(input, book?.status !== "read" && finishChecked, clientId);
    setBusy(false);
    if (result) return setError(result);
    onSaved(`Logged ${(endN ?? 0) - (toInt(start) ?? 0)} pages of “${book?.title}”.`);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Log a reading session">
      {sorted.length === 0 ? (
        <p className="py-6 text-ink-soft">Add a book to your library first, then you can log your reading here.</p>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="ls-book" className="label">
              Book
            </label>
            <select id="ls-book" className="field" value={bookId} onChange={(e) => pickBook(e.target.value)}>
              {sorted.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                  {b.author ? ` · ${b.author.split(",")[0]}` : ""}
                  {b.status === "read" ? " (finished)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ls-date" className="label">
                Day
              </label>
              <input id="ls-date" type="date" className="field" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label htmlFor="ls-start" className="label">
                From page
              </label>
              <input id="ls-start" className="field num" inputMode="numeric" value={start} onChange={(e) => setStart(digits(e.target.value))} />
            </div>
            <div>
              <label htmlFor="ls-end" className="label">
                To page
              </label>
              <input id="ls-end" className="field num" inputMode="numeric" placeholder={book?.pages ? `up to ${book.pages}` : ""} value={end} onChange={(e) => setEnd(digits(e.target.value))} />
            </div>
          </div>
          {endN != null && toInt(start) != null && endN > (toInt(start) as number) && (
            <p className="-mt-2 text-sm text-ink-soft">
              <span className="num">{endN - (toInt(start) as number)}</span> pages
            </p>
          )}

          <div>
            <label htmlFor="ls-note" className="label">
              Note (optional)
            </label>
            <textarea id="ls-note" className="field min-h-[4.5rem]" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where you read, how it felt…" />
          </div>

          {book && book.status !== "read" && (
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]"
                checked={finishChecked}
                onChange={(e) => {
                  setFinishedTouched(true);
                  setFinished(e.target.checked);
                }}
              />
              <span>
                I finished this book
                <span className="block text-ink-soft">Marks it as read on {date || "that day"}. Rate and review it from the book.</span>
              </span>
            </label>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save session"}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
