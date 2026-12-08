"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { todayISO } from "@/lib/date";
import { useLibrary } from "@/lib/library";
import { CONDITIONS, CONDITION_LABEL, copyLabel, CURRENCIES, FORMATS, FORMAT_LABEL, isHeld, openLoanOf, OWNERSHIPS, OWNERSHIP_LABEL, PRIORITY_LABEL, splitIsbn } from "@/lib/inventory";
import type { Book, BookCopy, BookEdition, BookLoan, BookLocation, Condition, CopyFormat, Ownership, WishlistItem, WishStatus } from "@/lib/types";
import { Sheet } from "./Sheet";

// ───────────── small shared pieces ─────────────

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

/** Busy and error state for a form that saves, closes and reports. */
function useSave(onClose: () => void, onSaved: (message: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | null>, message: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await fn();
    setBusy(false);
    if (problem) return setError(problem);
    onSaved(message);
    onClose();
  };
  return { busy, error, setError, run };
}

function Footer({ busy, error, onClose, label = "Save", disabled }: { busy: boolean; error: string | null; onClose: () => void; label?: string; disabled?: boolean }) {
  return (
    <>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={busy || disabled}>
          {busy ? "Saving…" : label}
        </button>
      </div>
    </>
  );
}

const byTitle = (a: Book, b: Book) => a.title.localeCompare(b.title);

function BookSelect({ id, value, onChange, books, disabled }: { id: string; value: string; onChange: (v: string) => void; books: Book[]; disabled?: boolean }) {
  const sorted = useMemo(() => [...books].sort(byTitle), [books]);
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">Choose a book…</option>
      {sorted.map((b) => (
        <option key={b.id} value={b.id}>
          {b.title}
          {b.author ? ` · ${b.author.split(",")[0]}` : ""}
        </option>
      ))}
    </select>
  );
}

function CurrencySelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Currency…</option>
      {CURRENCIES.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
}

const CURRENCY_KEY = "exlibris:lastCurrency";
const lastCurrency = (): string => {
  try {
    return localStorage.getItem(CURRENCY_KEY) ?? "";
  } catch {
    return "";
  }
};
const rememberCurrency = (c: string) => {
  try {
    if (c) localStorage.setItem(CURRENCY_KEY, c);
  } catch {
    /* a convenience only */
  }
};

/** "1,299.50" → 1299.5; empty → null; anything else → an error. */
function parseMoney(s: string): { value: number | null; error?: string } {
  const t = s.replace(/[\s,]/g, "");
  if (!t) return { value: null };
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { value: null, error: "Enter the price as a number, like 499 or 12.50." };
  return { value: Number(t) };
}

const nullIfEmpty = (s: string) => s.trim() || null;
const toInt = (s: string): number | null => (s.trim() === "" ? null : Number(s));

// ───────────── copy ─────────────

/** Add or change one copy: which book, which edition, what format, how you have it, where it is. */
export function CopySheet({ open, onClose, copy, bookId, onSaved }: { open: boolean; onClose: () => void; copy: BookCopy | null; bookId: string | null; onSaved: (m: string) => void }) {
  const lib = useLibrary();
  const { books, collection: c } = lib;
  const today = todayISO();
  const [book, setBook] = useState(copy?.book_id ?? bookId ?? "");
  const [format, setFormat] = useState<CopyFormat>(copy?.format ?? "physical");
  const [ownership, setOwnership] = useState<Ownership>(copy?.ownership ?? "owned");
  const [edition, setEdition] = useState(copy?.edition_id ?? "");
  const [date, setDate] = useState(copy?.purchase_date ?? "");
  const [price, setPrice] = useState(copy?.purchase_price != null ? String(copy.purchase_price) : "");
  const [currency, setCurrency] = useState(copy?.currency ?? lastCurrency());
  const [source, setSource] = useState(copy?.purchase_source ?? "");
  const [condition, setCondition] = useState<Condition | "">(copy?.condition ?? "");
  const [location, setLocation] = useState(copy?.location_id ?? "");
  const [shelf, setShelf] = useState(copy?.shelf_name ?? "");
  const [box, setBox] = useState(copy?.storage_box ?? "");
  const [signed, setSigned] = useState(copy?.signed ?? false);
  const [special, setSpecial] = useState(copy?.special_edition ?? false);
  const [notes, setNotes] = useState(copy?.notes ?? "");
  const { busy, error, setError, run } = useSave(onClose, onSaved);

  const editions = c.editions.filter((e) => e.book_id === book);
  const physical = format === "physical";
  const borrowed = ownership === "borrowed";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const money = borrowed ? { value: null } : parseMoney(price);
    if ("error" in money && money.error) return setError(money.error);
    const cur = money.value != null ? currency : currency || null;
    run(async () => {
      const result = await lib.saveRow("copies", {
        id: copy?.id,
        book_id: book,
        edition_id: edition || null,
        format,
        ownership,
        purchase_date: borrowed ? null : date || null,
        purchase_price: money.value,
        currency: money.value != null ? cur : null,
        purchase_source: borrowed ? null : nullIfEmpty(source),
        condition: physical && condition ? condition : null,
        location_id: location || null,
        shelf_name: physical ? nullIfEmpty(shelf) : null,
        storage_box: physical ? nullIfEmpty(box) : null,
        signed: physical && !borrowed ? signed : false,
        special_edition: physical && !borrowed ? special : false,
        notes: nullIfEmpty(notes),
      });
      if (!result && money.value != null && cur) rememberCurrency(cur);
      return result;
    }, copy ? "Copy updated." : "Copy added.");
  };

  return (
    <Sheet open={open} onClose={onClose} title={copy ? "Edit copy" : "Add a copy"} wide>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <Field id="cp-book" label="Book" hint={copy ? "A copy stays with its book." : "Not in your library yet? Add the book first, then its copy."}>
          <BookSelect id="cp-book" value={book} onChange={(v) => (setBook(v), setEdition(""))} books={books} disabled={Boolean(copy)} />
        </Field>

        <fieldset>
          <legend className="label">Format</legend>
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {FORMATS.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => setFormat(f)} className={`pill border border-line ${format === f ? "pill-on" : ""}`}>
                {FORMAT_LABEL[f]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="cp-own" label="How you have it">
            <select id="cp-own" className="field" value={ownership} onChange={(e) => setOwnership(e.target.value as Ownership)}>
              {OWNERSHIPS.map((o) => (
                <option key={o} value={o}>
                  {OWNERSHIP_LABEL[o]}
                </option>
              ))}
            </select>
          </Field>
          <Field id="cp-ed" label="Edition" hint={editions.length ? undefined : book ? "No editions saved for this book yet. Add them in the Editions tab." : undefined}>
            <select id="cp-ed" className="field" value={edition} onChange={(e) => setEdition(e.target.value)} disabled={!book}>
              <option value="">No specific edition</option>
              {editions.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {ed.label || ed.publisher || ed.isbn13 || ed.isbn10 || "Edition"}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {!borrowed && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="cp-date" label="Purchase date">
              <input id="cp-date" type="date" className="field" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field id="cp-source" label="Bought from">
              <input id="cp-source" className="field" maxLength={120} value={source} onChange={(e) => setSource(e.target.value)} placeholder="Bookshop, website, gift from…" />
            </Field>
            <Field id="cp-price" label="Price" hint="Prices are kept with their currency and never added across currencies.">
              <input id="cp-price" className="field num" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="optional" />
            </Field>
            <Field id="cp-cur" label="Currency">
              <CurrencySelect id="cp-cur" value={currency} onChange={setCurrency} />
            </Field>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="cp-loc" label="Location" hint={c.locations.length ? undefined : "Create places like “Study shelf” in the Locations tab."}>
            <select id="cp-loc" className="field" value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">No location</option>
              {c.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
          {physical && (
            <Field id="cp-cond" label="Condition">
              <select id="cp-cond" className="field" value={condition} onChange={(e) => setCondition(e.target.value as Condition | "")}>
                <option value="">Not set</option>
                {CONDITIONS.map((k) => (
                  <option key={k} value={k}>
                    {CONDITION_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {physical && (
            <>
              <Field id="cp-shelf" label="Shelf name">
                <input id="cp-shelf" className="field" maxLength={60} value={shelf} onChange={(e) => setShelf(e.target.value)} placeholder="e.g. Third shelf" />
              </Field>
              <Field id="cp-box" label="Storage box">
                <input id="cp-box" className="field" maxLength={60} value={box} onChange={(e) => setBox(e.target.value)} placeholder="e.g. Box 4" />
              </Field>
            </>
          )}
        </div>

        {physical && !borrowed && (
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2.5">
              <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={signed} onChange={(e) => setSigned(e.target.checked)} /> Signed copy
            </label>
            <label className="flex items-center gap-2.5">
              <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={special} onChange={(e) => setSpecial(e.target.checked)} /> Special edition
            </label>
          </div>
        )}

        <Field id="cp-notes" label="Notes">
          <textarea id="cp-notes" className="field min-h-[4.5rem]" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Footer busy={busy} error={error} onClose={onClose} label={copy ? "Save copy" : "Add copy"} />
      </form>
    </Sheet>
  );
}

// ───────────── edition ─────────────

export function EditionSheet({ open, onClose, edition, bookId, onSaved }: { open: boolean; onClose: () => void; edition: BookEdition | null; bookId: string | null; onSaved: (m: string) => void }) {
  const lib = useLibrary();
  const [book, setBook] = useState(edition?.book_id ?? bookId ?? "");
  const [label, setLabel] = useState(edition?.label ?? "");
  const [isbn, setIsbn] = useState(edition?.isbn13 ?? edition?.isbn10 ?? "");
  const [publisher, setPublisher] = useState(edition?.publisher ?? "");
  const [published, setPublished] = useState(edition?.publication_date ?? "");
  const [language, setLanguage] = useState(edition?.language ?? "");
  const [pages, setPages] = useState(edition?.page_count != null ? String(edition.page_count) : "");
  const [format, setFormat] = useState<CopyFormat | "">(edition?.format ?? "");
  const [cover, setCover] = useState(edition?.cover_url ?? "");
  const { busy, error, setError, run } = useSave(onClose, onSaved);
  const parsed = splitIsbn(isbn);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (parsed.error) return setError(parsed.error);
    run(
      () =>
        lib.saveRow("editions", {
          id: edition?.id,
          book_id: book,
          label: nullIfEmpty(label),
          isbn10: parsed.isbn10,
          isbn13: parsed.isbn13,
          publisher: nullIfEmpty(publisher),
          publication_date: published || null,
          language: nullIfEmpty(language),
          page_count: toInt(pages),
          format: format || null,
          cover_url: nullIfEmpty(cover),
        }),
      edition ? "Edition updated." : "Edition added.",
    );
  };

  return (
    <Sheet open={open} onClose={onClose} title={edition ? "Edit edition" : "Add an edition"} wide>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <Field id="ed-book" label="Book" hint="An edition is one printing of a title. Several editions of one book stay one book.">
          <BookSelect id="ed-book" value={book} onChange={setBook} books={lib.books} disabled={Boolean(edition)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ed-label" label="Edition name" hint="e.g. “Penguin Classics paperback”">
            <input id="ed-label" className="field" maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field id="ed-isbn" label="ISBN" hint={isbn && !parsed.error ? (parsed.isbn13 ? "Valid ISBN-13" : "Valid ISBN-10") : parsed.error && isbn ? <span className="text-danger">{parsed.error}</span> : "10 or 13 digits; hyphens are fine"}>
            <input id="ed-isbn" className="field num" inputMode="text" value={isbn} onChange={(e) => setIsbn(e.target.value)} />
          </Field>
          <Field id="ed-pub" label="Publisher">
            <input id="ed-pub" className="field" maxLength={120} value={publisher} onChange={(e) => setPublisher(e.target.value)} />
          </Field>
          <Field id="ed-date" label="Publication date">
            <input id="ed-date" type="date" className="field" value={published} onChange={(e) => setPublished(e.target.value)} />
          </Field>
          <Field id="ed-lang" label="Language">
            <input id="ed-lang" className="field" maxLength={40} value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="e.g. English" />
          </Field>
          <Field id="ed-pages" label="Pages">
            <input id="ed-pages" className="field num" inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          </Field>
          <Field id="ed-format" label="Format">
            <select id="ed-format" className="field" value={format} onChange={(e) => setFormat(e.target.value as CopyFormat | "")}>
              <option value="">Not set</option>
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABEL[f]}
                </option>
              ))}
            </select>
          </Field>
          <Field id="ed-cover" label="Cover link" hint="Optional web address of a cover image">
            <input id="ed-cover" className="field" inputMode="url" value={cover} onChange={(e) => setCover(e.target.value)} placeholder="https://…" />
          </Field>
        </div>
        <Footer busy={busy} error={error} onClose={onClose} label={edition ? "Save edition" : "Add edition"} />
      </form>
    </Sheet>
  );
}

// ───────────── lend / borrow ─────────────

/** Lend one of your copies, or record a book you borrowed. Editing keeps who and when. */
export function LoanSheet({ open, onClose, mode, loan, copyId, onSaved }: { open: boolean; onClose: () => void; mode: "lent" | "borrowed"; loan: BookLoan | null; copyId: string | null; onSaved: (m: string) => void }) {
  const lib = useLibrary();
  const { books, collection: c } = lib;
  const today = todayISO();
  const lendable = c.copies.filter((x) => isHeld(x) && (!openLoanOf(x.id, c.loans) || x.id === loan?.copy_id));
  const [copy, setCopy] = useState(loan?.copy_id ?? copyId ?? "");
  const [book, setBook] = useState("");
  const [format, setFormat] = useState<CopyFormat>("physical");
  const [person, setPerson] = useState(loan?.person ?? "");
  const [date, setDate] = useState(loan?.lent_date ?? today);
  const [due, setDue] = useState(loan?.expected_return ?? "");
  const [note, setNote] = useState(loan?.note ?? "");
  const { busy, error, run } = useSave(onClose, onSaved);
  const lent = mode === "lent";
  const creatingBorrow = !lent && !loan;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (creatingBorrow) {
      return run(() => lib.borrowBook({ book_id: book, format, person, lent_date: date, expected_return: due || null, note: nullIfEmpty(note) }), "Borrowed book recorded.");
    }
    run(
      () =>
        lib.saveRow("loans", {
          id: loan?.id,
          copy_id: copy,
          direction: mode,
          person,
          lent_date: date,
          expected_return: due || null,
          returned_date: loan?.returned_date ?? null,
          note: nullIfEmpty(note),
        }),
      loan ? "Loan updated." : "Loan recorded.",
    );
  };

  return (
    <Sheet open={open} onClose={onClose} title={lent ? (loan ? "Edit loan" : "Lend a book") : loan ? "Edit borrowed book" : "Borrow a book"}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        {lent ? (
          <Field id="ln-copy" label="Which copy?" hint={lendable.length ? undefined : "You have no copy available to lend. Add a copy you own first."}>
            <select id="ln-copy" className="field" value={copy} onChange={(e) => setCopy(e.target.value)} disabled={Boolean(loan)}>
              <option value="">Choose a copy…</option>
              {lendable.map((x) => (
                <option key={x.id} value={x.id}>
                  {copyLabel(x, books, c)}
                </option>
              ))}
            </select>
          </Field>
        ) : creatingBorrow ? (
          <>
            <Field id="ln-book" label="Book" hint="Not in your library yet? Add it first, then record the loan.">
              <BookSelect id="ln-book" value={book} onChange={setBook} books={books} />
            </Field>
            <fieldset>
              <legend className="label">Format</legend>
              <div role="radiogroup" className="flex flex-wrap gap-2">
                {FORMATS.map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => setFormat(f)} className={`pill border border-line ${format === f ? "pill-on" : ""}`}>
                    {FORMAT_LABEL[f]}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        ) : null}
        <Field id="ln-person" label={lent ? "Lent to" : "Borrowed from"}>
          <input id="ln-person" className="field" maxLength={80} value={person} onChange={(e) => setPerson(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ln-date" label={lent ? "Date lent" : "Date borrowed"}>
            <input id="ln-date" type="date" className="field" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field id="ln-due" label="Expected back by" hint="Overdue loans are flagged in the Collection Manager. SelfShelf doesn’t send reminders.">
            <input id="ln-due" type="date" className="field" value={due} min={date} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <Field id="ln-note" label="Note">
          <textarea id="ln-note" className="field min-h-[4rem]" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Footer busy={busy} error={error} onClose={onClose} label={loan ? "Save" : lent ? "Lend it" : "Record loan"} />
      </form>
    </Sheet>
  );
}

// ───────────── location ─────────────

export function LocationSheet({ open, onClose, location, onSaved }: { open: boolean; onClose: () => void; location: BookLocation | null; onSaved: (m: string) => void }) {
  const lib = useLibrary();
  const [name, setName] = useState(location?.name ?? "");
  const { busy, error, run } = useSave(onClose, onSaved);
  return (
    <Sheet open={open} onClose={onClose} title={location ? "Rename location" : "Add a location"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() => lib.saveRow("locations", { id: location?.id, name: name.trim() }), location ? "Location renamed." : "Location added.");
        }}
        className="space-y-5"
        noValidate
      >
        <Field id="lc-name" label="Name" hint="e.g. Bedroom shelf, Study, Storage box 2, Kindle">
          <input id="lc-name" className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Footer busy={busy} error={error} onClose={onClose} />
      </form>
    </Sheet>
  );
}

// ───────────── wishlist ─────────────

export function WishlistSheet({ open, onClose, item, onSaved }: { open: boolean; onClose: () => void; item: WishlistItem | null; onSaved: (m: string) => void }) {
  const lib = useLibrary();
  const [title, setTitle] = useState(item?.title ?? "");
  const [author, setAuthor] = useState(item?.author ?? "");
  const [edition, setEdition] = useState(item?.desired_edition ?? "");
  const [format, setFormat] = useState<CopyFormat | "">(item?.preferred_format ?? "");
  const [priority, setPriority] = useState<1 | 2 | 3>(item?.priority ?? 2);
  const [price, setPrice] = useState(item?.target_price != null ? String(item.target_price) : "");
  const [currency, setCurrency] = useState(item?.currency ?? lastCurrency());
  const [url, setUrl] = useState(item?.store_url ?? "");
  const [status, setStatus] = useState<WishStatus>(item?.status ?? "wanted");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const { busy, error, setError, run } = useSave(onClose, onSaved);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const money = parseMoney(price);
    if (money.error) return setError(money.error);
    run(async () => {
      const result = await lib.saveRow("wishlist", {
        id: item?.id,
        book_id: item?.book_id ?? null,
        title: title.trim(),
        author: nullIfEmpty(author),
        desired_edition: nullIfEmpty(edition),
        preferred_format: format || null,
        priority,
        target_price: money.value,
        currency: money.value != null ? currency || null : null,
        store_url: nullIfEmpty(url),
        status,
        notes: nullIfEmpty(notes),
      });
      if (!result && money.value != null) rememberCurrency(currency);
      return result;
    }, item ? "Wishlist updated." : "Added to your wishlist.");
  };

  return (
    <Sheet open={open} onClose={onClose} title={item ? "Edit wishlist item" : "Add to wishlist"} wide>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="wl-title" label="Title">
            <input id="wl-title" className="field" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field id="wl-author" label="Author">
            <input id="wl-author" className="field" maxLength={200} value={author} onChange={(e) => setAuthor(e.target.value)} />
          </Field>
          <Field id="wl-pri" label="Priority">
            <select id="wl-pri" className="field" value={priority} onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3)}>
              {([1, 2, 3] as const).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </Field>
          <Field id="wl-status" label="Status">
            <select id="wl-status" className="field" value={status} onChange={(e) => setStatus(e.target.value as WishStatus)}>
              <option value="wanted">Wanted</option>
              <option value="ordered">Ordered</option>
              <option value="purchased">Purchased</option>
            </select>
          </Field>
          <Field id="wl-format" label="Preferred format">
            <select id="wl-format" className="field" value={format} onChange={(e) => setFormat(e.target.value as CopyFormat | "")}>
              <option value="">Any</option>
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABEL[f]}
                </option>
              ))}
            </select>
          </Field>
          <Field id="wl-ed" label="Edition you want">
            <input id="wl-ed" className="field" maxLength={120} value={edition} onChange={(e) => setEdition(e.target.value)} placeholder="e.g. hardback, illustrated" />
          </Field>
          <Field id="wl-price" label="Target price">
            <input id="wl-price" className="field num" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="optional" />
          </Field>
          <Field id="wl-cur" label="Currency">
            <CurrencySelect id="wl-cur" value={currency} onChange={setCurrency} />
          </Field>
        </div>
        <Field id="wl-url" label="Store link" hint="A web address starting with http:// or https://">
          <input id="wl-url" className="field" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </Field>
        <Field id="wl-notes" label="Notes">
          <textarea id="wl-notes" className="field min-h-[4rem]" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Footer busy={busy} error={error} onClose={onClose} label={item ? "Save" : "Add to wishlist"} />
      </form>
    </Sheet>
  );
}

// ───────────── book details (series, language) ─────────────

export function BookMetaSheet({ open, onClose, book, onSaved }: { open: boolean; onClose: () => void; book: Book | null; onSaved: (m: string) => void }) {
  const lib = useLibrary();
  const [series, setSeries] = useState(book?.series ?? "");
  const [order, setOrder] = useState(book?.series_order != null ? String(book.series_order) : "");
  const [language, setLanguage] = useState(book?.language ?? "");
  const { busy, error, setError, run } = useSave(onClose, onSaved);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!book) return;
    const n = order.trim() === "" ? null : Number(order);
    if (n !== null && !Number.isFinite(n)) return setError("The place in the series has to be a number.");
    run(() => lib.saveBookMeta(book.id, { series: nullIfEmpty(series), series_order: n, language: nullIfEmpty(language) }), "Details saved.");
  };
  return (
    <Sheet open={open && Boolean(book)} onClose={onClose} title={book ? `Details: ${book.title}` : "Details"}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field id="bm-series" label="Series">
            <input id="bm-series" className="field" maxLength={120} value={series} onChange={(e) => setSeries(e.target.value)} />
          </Field>
          <Field id="bm-order" label="Book number">
            <input id="bm-order" className="field num" inputMode="decimal" value={order} onChange={(e) => setOrder(e.target.value.replace(/[^\d.]/g, "").slice(0, 7))} />
          </Field>
        </div>
        <Field id="bm-lang" label="Language">
          <input id="bm-lang" className="field" maxLength={40} value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="e.g. English" />
        </Field>
        <Footer busy={busy} error={error} onClose={onClose} />
      </form>
    </Sheet>
  );
}

// ───────────── confirm before deleting ─────────────

/** A delete button that asks first, then says what happened if it fails. */
export function ConfirmDelete({ label, what, onConfirm }: { label: string; what: string; onConfirm: () => Promise<string | null> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!asking) {
    return (
      <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setAsking(true)} aria-label={`${label}: ${what}`}>
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" role="group" aria-label={`Confirm: ${label} ${what}`}>
      <button
        type="button"
        className="btn-danger px-3 py-1.5"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const problem = await onConfirm();
          setBusy(false);
          if (problem) setError(problem);
          else setAsking(false);
        }}
      >
        {busy ? "Deleting…" : `Yes, ${label.toLowerCase()}`}
      </button>
      <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => (setAsking(false), setError(null))}>
        Keep
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
