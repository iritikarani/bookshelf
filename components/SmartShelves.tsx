"use client";

import { useMemo, useState, type FormEvent } from "react";
import { todayISO } from "@/lib/date";
import { useLibrary } from "@/lib/library";
import { collectionTags } from "@/lib/collections";
import { booksOnShelf, cleanRules, describeRules, isEmptyRules, MAX_SMART_SHELVES, PRESET_SHELVES, STATUS_LABEL, type SmartRules } from "@/lib/smartShelves";
import type { Book, ReadStatus } from "@/lib/types";
import { BookCover } from "./BookCover";
import { PlusIcon } from "./Icons";
import { Sheet } from "./Sheet";

interface Shelf {
  id: string;
  name: string;
  rules: SmartRules;
  saved: boolean;
}

const STATUS_ORDER: ReadStatus[] = ["reading", "to_read", "read", "dnf"];

/**
 * Smart shelves: lists that fill themselves from rules. Built-in ones are always there; you can
 * save your own. A smart shelf never moves a book, so your room stays exactly as you arranged it,
 * and a book can be on as many smart shelves as it matches.
 */
export function SmartShelves({ books, onOpen }: { books: Book[]; onOpen: (b: Book) => void }) {
  const lib = useLibrary();
  const today = todayISO();
  const ctx = useMemo(() => ({ today, sessionBookIds: new Set(lib.sessions.map((s) => s.book_id)) }), [today, lib.sessions]);
  const shelves: Shelf[] = useMemo(
    () => [...PRESET_SHELVES.map((p) => ({ ...p, saved: false })), ...lib.smartShelves.map((s) => ({ id: s.id, name: s.name, rules: s.rules, saved: true }))],
    [lib.smartShelves],
  );
  const counts = useMemo(() => new Map(shelves.map((s) => [s.id, booksOnShelf(books, s.rules, ctx)])), [shelves, books, ctx]);

  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Shelf | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const open = shelves.find((s) => s.id === openId) ?? null;
  const openBooks = open ? (counts.get(open.id) ?? []) : [];

  const remove = async (id: string) => {
    setDeleteError(null);
    try {
      await lib.deleteSmartShelf(id);
      setOpenId(null);
      setConfirmDelete(false);
    } catch {
      setDeleteError("Couldn’t delete that shelf. Try again.");
    }
  };

  return (
    <section aria-labelledby="smart-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="smart-title" className="font-serif text-2xl">
          Smart shelves
        </h2>
        <button type="button" className="btn-ghost bg-paper px-3 py-1.5" onClick={() => setEditing("new")}>
          <PlusIcon width={15} height={15} /> New smart shelf
        </button>
      </div>
      <p className="mb-3 text-sm text-ink-soft">They fill themselves from rules and never move your books.</p>
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-4">
        {shelves.map((s) => {
          const list = counts.get(s.id) ?? [];
          return (
            <li key={s.id} className="w-[46%] max-w-[230px] shrink-0 snap-start md:w-auto md:max-w-none">
              <button
                type="button"
                onClick={() => {
                  setOpenId(s.id);
                  setConfirmDelete(false);
                  setDeleteError(null);
                }}
                className="flex h-full w-full flex-col justify-between rounded-2xl bg-paper/90 p-3.5 text-left ring-1 ring-line/70 transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none"
              >
                <span className="flex h-14 items-end" aria-hidden>
                  {list.slice(0, 4).map((b, i) => (
                    <span key={b.id} className="-ml-2 h-12 w-8 overflow-hidden rounded-[2px] shadow ring-1 ring-paper first:ml-0" style={{ zIndex: 4 - i }}>
                      <BookCover book={b} />
                    </span>
                  ))}
                </span>
                <span className="mt-3 block">
                  <span className="block font-medium leading-snug">{s.name}</span>
                  <span className="num text-sm text-ink-soft">
                    {list.length} {list.length === 1 ? "book" : "books"}
                    {s.saved ? " · yours" : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <Sheet open={Boolean(open)} onClose={() => setOpenId(null)} title={open?.name ?? "Smart shelf"} wide>
        {open && (
          <>
            <p className="text-sm text-ink-soft">{describeRules(open.rules).join(" · ")}</p>
            <div className="mb-4 mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-ink-soft">
                {openBooks.length} {openBooks.length === 1 ? "book" : "books"}
              </p>
              {open.saved &&
                (confirmDelete ? (
                  <span className="flex gap-2">
                    <button type="button" className="btn-danger px-3 py-1.5" onClick={() => remove(open.id)}>
                      Delete this shelf
                    </button>
                    <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setConfirmDelete(false)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <span className="flex gap-2">
                    <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => (setEditing(open), setOpenId(null))}>
                      Edit rules
                    </button>
                    <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setConfirmDelete(true)}>
                      Delete
                    </button>
                  </span>
                ))}
            </div>
            {confirmDelete && <p className="mb-3 text-sm text-ink-soft">Only the shelf goes. Its books stay in your library.</p>}
            {deleteError && (
              <p role="alert" className="mb-3 text-sm text-danger">
                {deleteError}
              </p>
            )}
            {openBooks.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ink-soft/30 px-4 py-6 text-sm text-ink-soft">No books match yet. This shelf fills up by itself as your library changes.</p>
            ) : (
              <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-5">
                {openBooks.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      className="group block w-full text-left"
                      onClick={() => {
                        setOpenId(null);
                        onOpen(b);
                      }}
                      aria-label={`${b.title}${b.author ? ` by ${b.author}` : ""}. Open book.`}
                    >
                      <div className="aspect-[2/3] overflow-hidden rounded-[3px] shadow-md transition group-hover:-translate-y-1 motion-reduce:transform-none">
                        <BookCover book={b} />
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs font-medium leading-snug">{b.title}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Sheet>

      <ShelfBuilder
        key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
        shelf={editing === "new" || editing === null ? null : editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
        books={books}
        ctx={ctx}
        disabled={!lib.smartReady}
        onSave={lib.saveSmartShelf}
      />
    </section>
  );
}

function ShelfBuilder({
  shelf,
  open,
  onClose,
  books,
  ctx,
  disabled,
  onSave,
}: {
  shelf: Shelf | null;
  open: boolean;
  onClose: () => void;
  books: Book[];
  ctx: { today: string; sessionBookIds: ReadonlySet<string> };
  disabled: boolean;
  onSave: (input: { id?: string; name: string; rules: SmartRules }) => Promise<string | null>;
}) {
  const start = shelf?.rules ?? {};
  const [name, setName] = useState(shelf?.name ?? "");
  const [statuses, setStatuses] = useState<ReadStatus[]>(start.statuses ?? []);
  const [minRating, setMinRating] = useState(String(start.minRating ?? ""));
  const [favourite, setFavourite] = useState(Boolean(start.favourite));
  const [author, setAuthor] = useState(start.author ?? "");
  const [genre, setGenre] = useState(start.genre ?? "");
  const [tag, setTag] = useState(start.tag ?? "");
  const [finished, setFinished] = useState<string>(start.finished ?? "");
  const [added, setAdded] = useState<string>(start.added ?? "");
  const [neverStarted, setNeverStarted] = useState(Boolean(start.neverStarted));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules: SmartRules = cleanRules({
    statuses: statuses.length ? statuses : undefined,
    minRating: minRating ? Number(minRating) : undefined,
    favourite,
    author,
    genre,
    tag,
    finished: finished || undefined,
    added: added || undefined,
    neverStarted,
  });
  const matches = isEmptyRules(rules) ? 0 : booksOnShelf(books, rules, ctx).length;
  const genres = useMemo(() => [...new Set(books.map((b) => b.genre?.trim()).filter((g): g is string => Boolean(g)))].sort(), [books]);
  const tags = useMemo(() => collectionTags(books), [books]);

  const toggle = (s: ReadStatus) => setStatuses((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await onSave({ id: shelf?.id, name, rules });
    setBusy(false);
    if (result) return setError(result);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={shelf ? "Edit smart shelf" : "New smart shelf"} wide>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <label htmlFor="ss-name" className="label">
            Name
          </label>
          <input id="ss-name" className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cosy mysteries" />
        </div>

        <fieldset>
          <legend className="label">Reading status (any of)</legend>
          <div className="flex flex-wrap gap-2">
            {STATUS_ORDER.map((s) => (
              <label key={s} className={`pill cursor-pointer border border-line ${statuses.includes(s) ? "pill-on" : ""}`}>
                <input type="checkbox" className="sr-only" checked={statuses.includes(s)} onChange={() => toggle(s)} />
                {STATUS_LABEL[s]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ss-rating" className="label">
              Rating
            </label>
            <select id="ss-rating" className="field" value={minRating} onChange={(e) => setMinRating(e.target.value)}>
              <option value="">Any</option>
              {[3, 3.5, 4, 4.5, 5].map((n) => (
                <option key={n} value={n}>
                  {n === 5 ? "5 stars" : `${n} stars or more`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ss-tag" className="label">
              Collection
            </label>
            <select id="ss-tag" className="field" value={tag} onChange={(e) => setTag(e.target.value)}>
              <option value="">Any</option>
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ss-author" className="label">
              Author contains
            </label>
            <input id="ss-author" className="field" maxLength={60} value={author} onChange={(e) => setAuthor(e.target.value)} />
          </div>
          <div>
            <label htmlFor="ss-genre" className="label">
              Genre contains
            </label>
            <input id="ss-genre" className="field" list="ss-genres" maxLength={60} value={genre} onChange={(e) => setGenre(e.target.value)} />
            <datalist id="ss-genres">
              {genres.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="ss-finished" className="label">
              Finished
            </label>
            <select id="ss-finished" className="field" value={finished} onChange={(e) => setFinished(e.target.value)}>
              <option value="">Any time</option>
              <option value="month">This month</option>
              <option value="30d">In the last 30 days</option>
              <option value="year">This year</option>
            </select>
          </div>
          <div>
            <label htmlFor="ss-added" className="label">
              Added to library
            </label>
            <select id="ss-added" className="field" value={added} onChange={(e) => setAdded(e.target.value)}>
              <option value="">Any time</option>
              <option value="30d">In the last 30 days</option>
              <option value="year">This year</option>
            </select>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-3">
            <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={favourite} onChange={(e) => setFavourite(e.target.checked)} /> Favourites only
          </label>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]" checked={neverStarted} onChange={(e) => setNeverStarted(e.target.checked)} />
            <span>
              Never started
              <span className="block text-ink-soft">No page recorded, no start date and no logged session.</span>
            </span>
          </label>
        </div>

        <p className="rounded-xl bg-wall px-4 py-3 text-sm" aria-live="polite">
          {isEmptyRules(rules) ? "Choose at least one rule to see what it collects." : (
            <>
              This shelf would hold <span className="num font-medium">{matches}</span> {matches === 1 ? "book" : "books"} right now, and keeps filling as your library changes.
            </>
          )}
        </p>
        {disabled && <p className="text-sm text-danger">Saving needs one Supabase step first: run migration 0015_smart_shelves.sql.</p>}
        {error && (
          <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-ink-soft">Up to {MAX_SMART_SHELVES} saved shelves.</p>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy || disabled}>
              {busy ? "Saving…" : "Save shelf"}
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
