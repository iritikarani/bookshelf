"use client";

import { useMemo, useState, type ReactNode } from "react";
import { formatDate, todayISO } from "@/lib/date";
import { useLibrary } from "@/lib/library";
import {
  bookRows,
  CONDITION_LABEL,
  copyLabel,
  FORMAT_LABEL,
  formatMoney,
  inventorySummary,
  isHeld,
  isOpenLoan,
  isOverdue,
  locationName,
  openLoanOf,
  OWNERSHIP_LABEL,
  paginate,
  PRIORITY_LABEL,
  sortBy,
  textMatch,
  type SortDir,
} from "@/lib/inventory";
import type { Book, BookCopy, BookEdition, BookLoan, BookLocation, CopyFormat, WishlistItem } from "@/lib/types";
import { CountBars } from "./BarChart";
import { EmptyState, PageTitle } from "./AppNav";
import { BookMetaSheet, ConfirmDelete, CopySheet, EditionSheet, LoanSheet, LocationSheet, WishlistSheet } from "./CollectionForms";
import { ChevronDown, ChevronUp, PencilIcon, PlusIcon, SearchIcon } from "./Icons";

type View = "books" | "physical" | "ebook" | "audiobook" | "wishlist" | "borrowed" | "lent" | "editions" | "locations" | "insights";

const PAGE_SIZE = 20;

function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card px-4 py-3.5">
      <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{label}</p>
      <div className="num mt-1 text-3xl leading-none">{value}</div>
      {sub && <p className="mt-1.5 text-sm text-ink-soft">{sub}</p>}
    </div>
  );
}

/** A column heading that sorts when pressed. */
function SortTh({ label, id, sort, onSort, className = "" }: { label: string; id: string; sort: { key: string; dir: SortDir }; onSort: (k: string) => void; className?: string }) {
  const on = sort.key === id;
  return (
    <th scope="col" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={`px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-ink-soft ${className}`}>
      <button type="button" onClick={() => onSort(id)} className="inline-flex items-center gap-1 hover:text-ink">
        {label}
        {on ? sort.dir === "asc" ? <ChevronUp width={13} height={13} /> : <ChevronDown width={13} height={13} /> : null}
      </button>
    </th>
  );
}

function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (pages <= 1) return <p className="mt-3 text-sm text-ink-soft">{total} {total === 1 ? "row" : "rows"}</p>;
  return (
    <div className="mt-3 flex items-center justify-between gap-3 text-sm">
      <span className="text-ink-soft">
        Page <span className="num">{page}</span> of <span className="num">{pages}</span> · {total} rows
      </span>
      <span className="flex gap-2">
        <button type="button" className="btn-ghost px-3 py-1.5" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <button type="button" className="btn-ghost px-3 py-1.5" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </span>
    </div>
  );
}

const money = (amount: number | null, currency: string | null) => (amount != null && currency ? formatMoney(amount, currency) : null);

/**
 * Collection Manager: what you own, in which format and where, what you've lent or borrowed, what
 * you want, and what it all adds up to. Everything is worked out from rows you entered
 * (lib/inventory.ts): nothing is guessed, and money is never added across currencies.
 */
export function CollectionManagerPage({ onOpen, onNotice }: { onOpen: (b: Book) => void; onNotice: (m: string) => void }) {
  const lib = useLibrary();
  const { books, collection: c, collectionReady } = lib;
  const today = todayISO();
  const [view, setView] = useState<View>("books");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: SortDir }>({ key: "title", dir: "asc" });
  const [page, setPage] = useState(1);

  const [copySheet, setCopySheet] = useState<{ copy: BookCopy | null; bookId: string | null } | null>(null);
  const [editionSheet, setEditionSheet] = useState<{ edition: BookEdition | null; bookId: string | null } | null>(null);
  const [loanSheet, setLoanSheet] = useState<{ mode: "lent" | "borrowed"; loan: BookLoan | null; copyId: string | null } | null>(null);
  const [locationSheet, setLocationSheet] = useState<{ location: BookLocation | null } | null>(null);
  const [wishSheet, setWishSheet] = useState<{ item: WishlistItem | null } | null>(null);
  const [metaBook, setMetaBook] = useState<Book | null>(null);

  const summary = useMemo(() => inventorySummary(books, c, today), [books, c, today]);
  const rows = useMemo(() => bookRows(books, c), [books, c]);
  const bookOf = (id: string) => books.find((b) => b.id === id);

  const choose = (v: View) => {
    setView(v);
    setQ("");
    setPage(1);
    setSort({ key: v === "wishlist" ? "priority" : v === "borrowed" || v === "lent" ? "date" : v === "locations" ? "name" : "title", dir: "asc" });
  };
  const onSort = (key: string) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
    setPage(1);
  };

  const openLoans = c.loans.filter(isOpenLoan);
  const counts: Record<View, number | null> = {
    books: books.length,
    physical: c.copies.filter((x) => isHeld(x) && x.format === "physical").length,
    ebook: c.copies.filter((x) => isHeld(x) && x.format === "ebook").length,
    audiobook: c.copies.filter((x) => isHeld(x) && x.format === "audiobook").length,
    wishlist: c.wishlist.filter((w) => w.status !== "purchased").length,
    borrowed: openLoans.filter((l) => l.direction === "borrowed").length,
    lent: openLoans.filter((l) => l.direction === "lent").length,
    editions: c.editions.length,
    locations: c.locations.length,
    insights: null,
  };
  const TABS: { id: View; label: string }[] = [
    { id: "books", label: "All books" },
    { id: "physical", label: "Physical" },
    { id: "ebook", label: "Ebooks" },
    { id: "audiobook", label: "Audiobooks" },
    { id: "wishlist", label: "Wishlist" },
    { id: "borrowed", label: "Borrowed" },
    { id: "lent", label: "Lent" },
    { id: "editions", label: "Editions" },
    { id: "locations", label: "Locations" },
    { id: "insights", label: "Insights" },
  ];

  const addAction = (() => {
    switch (view) {
      case "wishlist":
        return { label: "Add to wishlist", run: () => setWishSheet({ item: null }) };
      case "borrowed":
        return { label: "Borrow a book", run: () => setLoanSheet({ mode: "borrowed", loan: null, copyId: null }) };
      case "lent":
        return { label: "Lend a book", run: () => setLoanSheet({ mode: "lent", loan: null, copyId: null }) };
      case "editions":
        return { label: "Add edition", run: () => setEditionSheet({ edition: null, bookId: null }) };
      case "locations":
        return { label: "Add location", run: () => setLocationSheet({ location: null }) };
      case "insights":
        return null;
      default:
        return { label: "Add a copy", run: () => setCopySheet({ copy: null, bookId: null }) };
    }
  })();

  // ── the table for the current view ──
  const table = (() => {
    const search = (text: string) => !q.trim() || textMatch(text, q);
    const dir = sort.dir;

    if (view === "books") {
      const list = rows.filter((r) => search(`${r.book.title} ${r.book.author} ${r.book.series ?? ""} ${r.book.genre ?? ""} ${r.locations.join(" ")}`));
      const key: Record<string, (r: (typeof rows)[number]) => string | number | null> = {
        title: (r) => r.book.title,
        author: (r) => r.book.author,
        series: (r) => r.book.series ?? null,
        copies: (r) => r.held,
        location: (r) => r.locations[0] ?? null,
      };
      return { kind: "books" as const, ...paginate(sortBy(list, key[sort.key] ?? key.title, dir), page, PAGE_SIZE) };
    }

    if (view === "physical" || view === "ebook" || view === "audiobook") {
      const fmt: CopyFormat = view;
      const list = c.copies
        .filter((x) => x.format === fmt && x.ownership !== "borrowed")
        .filter((x) => search(`${bookOf(x.book_id)?.title ?? ""} ${bookOf(x.book_id)?.author ?? ""} ${x.purchase_source ?? ""} ${locationName(c, x.location_id) ?? ""} ${x.shelf_name ?? ""} ${x.storage_box ?? ""}`));
      const key: Record<string, (x: BookCopy) => string | number | null> = {
        title: (x) => bookOf(x.book_id)?.title ?? "",
        status: (x) => OWNERSHIP_LABEL[x.ownership],
        location: (x) => locationName(c, x.location_id),
        date: (x) => x.purchase_date,
        price: (x) => x.purchase_price,
      };
      return { kind: "copies" as const, ...paginate(sortBy(list, key[sort.key] ?? key.title, dir), page, PAGE_SIZE) };
    }

    if (view === "borrowed" || view === "lent") {
      const list = c.loans
        .filter((l) => l.direction === view)
        .filter((l) => search(`${l.person} ${(() => { const cp = c.copies.find((x) => x.id === l.copy_id); return cp ? (bookOf(cp.book_id)?.title ?? "") : ""; })()}`));
      const titleOf = (l: BookLoan) => { const cp = c.copies.find((x) => x.id === l.copy_id); return cp ? (bookOf(cp.book_id)?.title ?? "") : ""; };
      const key: Record<string, (l: BookLoan) => string | number | null> = {
        title: titleOf,
        person: (l) => l.person,
        date: (l) => l.lent_date,
        due: (l) => l.expected_return,
        status: (l) => (l.returned_date ? 1 : 0),
      };
      // Open loans first, whatever the sort.
      const sorted = sortBy(list, key[sort.key] ?? key.date, dir);
      const open = sorted.filter(isOpenLoan);
      const done = sorted.filter((l) => !isOpenLoan(l));
      return { kind: "loans" as const, ...paginate([...open, ...done], page, PAGE_SIZE) };
    }

    if (view === "wishlist") {
      const list = c.wishlist.filter((w) => search(`${w.title} ${w.author ?? ""} ${w.notes ?? ""}`));
      const key: Record<string, (w: WishlistItem) => string | number | null> = {
        title: (w) => w.title,
        priority: (w) => w.priority,
        price: (w) => w.target_price,
        status: (w) => w.status,
      };
      return { kind: "wishlist" as const, ...paginate(sortBy(list, key[sort.key] ?? key.priority, dir), page, PAGE_SIZE) };
    }

    if (view === "editions") {
      const list = c.editions.filter((e) => search(`${bookOf(e.book_id)?.title ?? ""} ${e.label ?? ""} ${e.publisher ?? ""} ${e.isbn13 ?? ""} ${e.isbn10 ?? ""} ${e.language ?? ""}`));
      const key: Record<string, (e: BookEdition) => string | number | null> = {
        title: (e) => bookOf(e.book_id)?.title ?? "",
        publisher: (e) => e.publisher,
        date: (e) => e.publication_date,
        language: (e) => e.language,
      };
      return { kind: "editions" as const, ...paginate(sortBy(list, key[sort.key] ?? key.title, dir), page, PAGE_SIZE) };
    }

    if (view === "locations") {
      const list = c.locations.filter((l) => search(l.name));
      const n = (l: BookLocation) => c.copies.filter((x) => x.location_id === l.id && isHeld(x)).length;
      return { kind: "locations" as const, ...paginate(sortBy(list, sort.key === "count" ? n : (l) => l.name, dir), page, PAGE_SIZE) };
    }
    return null;
  })();

  const copiesOf = (loc: BookLocation) => c.copies.filter((x) => x.location_id === loc.id && isHeld(x)).length;

  const returnLoan = async (l: BookLoan) => {
    const problem = await lib.returnLoan(l.id);
    onNotice(problem ?? (l.direction === "lent" ? "Marked as returned to you." : "Marked as given back."));
  };

  const btnRow = "flex flex-wrap items-center gap-1.5";
  const th = (label: string, id: string, cls = "") => <SortTh label={label} id={id} sort={sort} onSort={onSort} className={cls} />;
  const plainTh = (label: string, cls = "") => (
    <th scope="col" className={`px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-ink-soft ${cls}`}>
      {label}
    </th>
  );
  const td = "px-3 py-2.5 align-top";

  const titleCell = (b: Book | undefined, extra?: ReactNode) =>
    b ? (
      <button type="button" onClick={() => onOpen(b)} className="text-left font-medium hover:underline">
        {b.title}
        {extra}
      </button>
    ) : (
      <span className="text-ink-soft">A book that was removed</span>
    );

  return (
    <div>
      <PageTitle title="Collection" sub="What you own, where it is, and who has it.">
        {addAction && collectionReady && (
          <button type="button" className="btn-primary" onClick={addAction.run}>
            <PlusIcon width={16} height={16} /> {addAction.label}
          </button>
        )}
      </PageTitle>

      {!collectionReady ? (
        <div role="status" className="card mb-6 border-l-4 border-l-accent px-4 py-3.5 text-sm">
          <p className="font-semibold">One Supabase step needed</p>
          <p className="mt-1 text-ink-soft">The Collection Manager stores copies, editions, loans and a wishlist in new tables. Run <code>supabase/migrations/0016_collection_manager.sql</code> in the Supabase SQL editor, then reload. Until then this page can’t save anything.</p>
        </div>
      ) : books.length === 0 && c.wishlist.length === 0 ? (
        <EmptyState icon="📦" title="Nothing to catalogue yet" action={<button type="button" className="btn-primary" onClick={() => setWishSheet({ item: null })}>Add to wishlist</button>}>
          Add books to your library first, then record the copies you own here. You can also start a wishlist for books you want.
        </EmptyState>
      ) : (
        <>
          <section aria-label="Collection summary" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Books owned" value={summary.booksOwned} sub={`of ${books.length} in your library`} />
            <Tile label="Copies" value={summary.physical + summary.ebooks + summary.audiobooks} sub={`${summary.physical} physical · ${summary.ebooks} ebook · ${summary.audiobooks} audio`} />
            <Tile
              label="Out on loan"
              value={summary.lentNow + summary.borrowedNow}
              sub={summary.overdue ? <span className="font-medium text-danger">{summary.overdue} overdue</span> : `${summary.lentNow} lent · ${summary.borrowedNow} borrowed`}
            />
            <Tile
              label="Value at cost"
              value={summary.value.length === 0 ? "—" : summary.value.length === 1 ? formatMoney(summary.value[0].total, summary.value[0].currency) : `${summary.value.length} currencies`}
              sub={summary.value.length > 1 ? "See Insights; never added together" : summary.unpriced ? `${summary.unpriced} copies have no price` : "What you paid"}
            />
          </section>

          <div role="tablist" aria-label="Collection views" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={view === t.id} onClick={() => choose(t.id)} className={`pill shrink-0 border border-line ${view === t.id ? "pill-on" : ""}`}>
                {t.label}
                {counts[t.id] != null && <span className="num ml-1.5 opacity-70">{counts[t.id]}</span>}
              </button>
            ))}
          </div>

          {view !== "insights" && (
            <div className="relative mb-4 max-w-md">
              <SearchIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input
                aria-label="Search this list"
                type="search"
                className="field pl-9"
                placeholder="Search this list"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          )}

          {table && table.total === 0 && (
            <p className="card px-4 py-8 text-center text-ink-soft">
              {q.trim()
                ? "Nothing matches that search."
                : view === "books"
                  ? "No books yet."
                  : view === "wishlist"
                    ? "Your wishlist is empty. Add a book you want and it will wait here."
                    : view === "borrowed"
                      ? "You haven’t recorded any borrowed books."
                      : view === "lent"
                        ? "You haven’t lent any books out."
                        : view === "editions"
                          ? "No editions saved. Add one when you want to tell printings of a book apart."
                          : view === "locations"
                            ? "No locations yet. Add places like “Study shelf” or “Kindle”."
                            : `You haven’t recorded any ${FORMAT_LABEL[view as CopyFormat].toLowerCase()} copies yet.`}
            </p>
          )}

          {table && table.total > 0 && (
            <>
              <div className="card overflow-x-auto p-0">
                <table className="w-full min-w-[640px] text-sm">
                  {table.kind === "books" && (
                    <>
                      <thead className="border-b border-line">
                        <tr>
                          {th("Title", "title")}
                          {th("Author", "author")}
                          {th("Series", "series")}
                          {th("Copies held", "copies")}
                          {th("Where", "location")}
                          {plainTh("")}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {table.rows.map((r) => (
                          <tr key={r.book.id}>
                            <td className={td}>{titleCell(r.book, r.lent ? <span className="pill ml-2 text-xs">Lent out</span> : null)}</td>
                            <td className={`${td} text-ink-soft`}>{r.book.author}</td>
                            <td className={`${td} text-ink-soft`}>
                              {r.book.series ? `${r.book.series}${r.book.series_order != null ? ` #${r.book.series_order}` : ""}` : "—"}
                            </td>
                            <td className={td}>
                              {r.held ? (
                                <span>
                                  <span className="num">{r.held}</span> <span className="text-ink-soft">({r.formats.map((f) => FORMAT_LABEL[f]).join(", ")})</span>
                                </span>
                              ) : (
                                <span className="text-ink-soft">None recorded</span>
                              )}
                            </td>
                            <td className={`${td} text-ink-soft`}>{r.locations.join(", ") || "—"}</td>
                            <td className={`${td} text-right`}>
                              <span className={btnRow}>
                                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setCopySheet({ copy: null, bookId: r.book.id })}>
                                  Add copy
                                </button>
                                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setMetaBook(r.book)} aria-label={`Series and language for ${r.book.title}`}>
                                  <PencilIcon width={14} height={14} />
                                </button>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  )}

                  {table.kind === "copies" && (
                    <>
                      <thead className="border-b border-line">
                        <tr>
                          {th("Title", "title")}
                          {th("Status", "status")}
                          {th("Where", "location")}
                          {th("Bought", "date")}
                          {th("Price", "price")}
                          {plainTh("")}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {table.rows.map((x) => {
                          const loan = openLoanOf(x.id, c.loans);
                          const where = [locationName(c, x.location_id), x.shelf_name, x.storage_box].filter(Boolean).join(" · ");
                          const edition = c.editions.find((e) => e.id === x.edition_id);
                          return (
                            <tr key={x.id}>
                              <td className={td}>
                                {titleCell(bookOf(x.book_id))}
                                <p className="mt-0.5 text-xs text-ink-soft">
                                  {[edition?.label || edition?.publisher, x.condition ? CONDITION_LABEL[x.condition] : null, x.signed ? "Signed" : null, x.special_edition ? "Special edition" : null].filter(Boolean).join(" · ")}
                                </p>
                              </td>
                              <td className={td}>
                                {OWNERSHIP_LABEL[x.ownership]}
                                {loan?.direction === "lent" && <span className={`pill ml-2 text-xs ${isOverdue(loan, today) ? "text-danger" : ""}`}>{isOverdue(loan, today) ? "Overdue" : "Lent out"}</span>}
                              </td>
                              <td className={`${td} text-ink-soft`}>{where || "—"}</td>
                              <td className={`${td} text-ink-soft`}>{x.purchase_date ? formatDate(x.purchase_date) : "—"}</td>
                              <td className={`${td} num`}>{money(x.purchase_price, x.currency) ?? <span className="text-ink-soft">—</span>}</td>
                              <td className={`${td} text-right`}>
                                <span className={btnRow}>
                                  {isHeld(x) && !loan && x.format === "physical" && (
                                    <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setLoanSheet({ mode: "lent", loan: null, copyId: x.id })}>
                                      Lend
                                    </button>
                                  )}
                                  <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setCopySheet({ copy: x, bookId: null })} aria-label={`Edit ${copyLabel(x, books, c)}`}>
                                    <PencilIcon width={14} height={14} />
                                  </button>
                                  <ConfirmDelete label="Delete" what={copyLabel(x, books, c)} onConfirm={() => lib.deleteRow("copies", x.id)} />
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </>
                  )}

                  {table.kind === "loans" && (
                    <>
                      <thead className="border-b border-line">
                        <tr>
                          {th("Title", "title")}
                          {th(view === "lent" ? "Lent to" : "Borrowed from", "person")}
                          {th("Since", "date")}
                          {th("Due", "due")}
                          {th("Status", "status")}
                          {plainTh("")}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {table.rows.map((l) => {
                          const copy = c.copies.find((x) => x.id === l.copy_id);
                          const late = isOverdue(l, today);
                          return (
                            <tr key={l.id}>
                              <td className={td}>{titleCell(copy ? bookOf(copy.book_id) : undefined)}</td>
                              <td className={td}>{l.person}</td>
                              <td className={`${td} text-ink-soft`}>{formatDate(l.lent_date)}</td>
                              <td className={`${td} ${late ? "font-medium text-danger" : "text-ink-soft"}`}>{l.expected_return ? formatDate(l.expected_return) : "—"}</td>
                              <td className={td}>{l.returned_date ? `Returned ${formatDate(l.returned_date)}` : late ? "Overdue" : "Out"}</td>
                              <td className={`${td} text-right`}>
                                <span className={btnRow}>
                                  {isOpenLoan(l) && (
                                    <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => returnLoan(l)}>
                                      {l.direction === "lent" ? "Got it back" : "Gave it back"}
                                    </button>
                                  )}
                                  {isOpenLoan(l) && (
                                    <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setLoanSheet({ mode: l.direction, loan: l, copyId: l.copy_id })} aria-label="Edit loan">
                                      <PencilIcon width={14} height={14} />
                                    </button>
                                  )}
                                  <ConfirmDelete label="Delete" what="this loan record" onConfirm={() => lib.deleteRow("loans", l.id)} />
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </>
                  )}

                  {table.kind === "wishlist" && (
                    <>
                      <thead className="border-b border-line">
                        <tr>
                          {th("Title", "title")}
                          {th("Priority", "priority")}
                          {th("Status", "status")}
                          {th("Target", "price")}
                          {plainTh("")}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {table.rows.map((w) => (
                          <tr key={w.id}>
                            <td className={td}>
                              <p className="font-medium">{w.title}</p>
                              <p className="text-xs text-ink-soft">{[w.author, w.preferred_format ? FORMAT_LABEL[w.preferred_format] : null, w.desired_edition].filter(Boolean).join(" · ")}</p>
                              {w.store_url && (
                                <a href={w.store_url} target="_blank" rel="noopener noreferrer nofollow" className="text-xs text-accent underline">
                                  Store link
                                </a>
                              )}
                            </td>
                            <td className={td}>{PRIORITY_LABEL[w.priority]}</td>
                            <td className={`${td} capitalize`}>{w.status}</td>
                            <td className={`${td} num`}>{money(w.target_price, w.currency) ?? <span className="text-ink-soft">—</span>}</td>
                            <td className={`${td} text-right`}>
                              <span className={btnRow}>
                                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setWishSheet({ item: w })} aria-label={`Edit ${w.title}`}>
                                  <PencilIcon width={14} height={14} />
                                </button>
                                <ConfirmDelete label="Delete" what={w.title} onConfirm={() => lib.deleteRow("wishlist", w.id)} />
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  )}

                  {table.kind === "editions" && (
                    <>
                      <thead className="border-b border-line">
                        <tr>
                          {th("Book", "title")}
                          {plainTh("Edition")}
                          {th("Publisher", "publisher")}
                          {th("Published", "date")}
                          {th("Language", "language")}
                          {plainTh("")}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {table.rows.map((e) => (
                          <tr key={e.id}>
                            <td className={td}>{titleCell(bookOf(e.book_id))}</td>
                            <td className={td}>
                              {e.label || "—"}
                              <p className="num text-xs text-ink-soft">{e.isbn13 ?? e.isbn10 ?? ""}</p>
                            </td>
                            <td className={`${td} text-ink-soft`}>{e.publisher ?? "—"}</td>
                            <td className={`${td} text-ink-soft`}>{e.publication_date ? formatDate(e.publication_date) : "—"}</td>
                            <td className={`${td} text-ink-soft`}>{e.language ?? "—"}</td>
                            <td className={`${td} text-right`}>
                              <span className={btnRow}>
                                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setEditionSheet({ edition: e, bookId: null })} aria-label="Edit edition">
                                  <PencilIcon width={14} height={14} />
                                </button>
                                <ConfirmDelete label="Delete" what="this edition" onConfirm={() => lib.deleteRow("editions", e.id)} />
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  )}

                  {table.kind === "locations" && (
                    <>
                      <thead className="border-b border-line">
                        <tr>
                          {th("Location", "name")}
                          {th("Copies held", "count")}
                          {plainTh("")}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {table.rows.map((l) => (
                          <tr key={l.id}>
                            <td className={`${td} font-medium`}>{l.name}</td>
                            <td className={`${td} num`}>{copiesOf(l)}</td>
                            <td className={`${td} text-right`}>
                              <span className={btnRow}>
                                <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setLocationSheet({ location: l })} aria-label={`Rename ${l.name}`}>
                                  <PencilIcon width={14} height={14} />
                                </button>
                                <ConfirmDelete label="Delete" what={`${l.name} (its copies stay, just unplaced)`} onConfirm={() => lib.deleteRow("locations", l.id)} />
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  )}
                </table>
              </div>
              <Pager page={table.page} pages={table.pages} total={table.total} onPage={setPage} />
            </>
          )}

          {view === "insights" && (
            <div className="grid gap-4 md:grid-cols-2">
              <section className="card p-4 md:col-span-2" aria-labelledby="ins-value">
                <h2 id="ins-value" className="font-serif text-xl">
                  Value at what you paid
                </h2>
                {summary.value.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-soft">Add a purchase price (with its currency) to a copy and the total appears here.</p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
                    {summary.value.map((v) => (
                      <li key={v.currency}>
                        <p className="num text-2xl">{formatMoney(v.total, v.currency)}</p>
                        <p className="text-sm text-ink-soft">{v.copies} {v.copies === 1 ? "copy" : "copies"}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-xs text-ink-soft">
                  One total per currency, never converted or added together. It counts copies you hold, at the price you paid{summary.unpriced ? `; ${summary.unpriced} held ${summary.unpriced === 1 ? "copy has" : "copies have"} no price` : ""}. It is not a market value.
                </p>
              </section>
              <section className="card p-4" aria-labelledby="ins-format">
                <h2 id="ins-format" className="mb-3 font-serif text-xl">By format</h2>
                <CountBars rows={summary.byFormat} empty="No copies recorded yet." />
              </section>
              <section className="card p-4" aria-labelledby="ins-loc">
                <h2 id="ins-loc" className="mb-3 font-serif text-xl">By location</h2>
                <CountBars rows={summary.byLocation} empty="No copies recorded yet." />
              </section>
              <section className="card p-4" aria-labelledby="ins-author">
                <h2 id="ins-author" className="mb-3 font-serif text-xl">Authors you own most</h2>
                <CountBars rows={summary.byAuthor} empty="Record a copy to see this." />
              </section>
              <section className="card p-4" aria-labelledby="ins-genre">
                <h2 id="ins-genre" className="mb-3 font-serif text-xl">Genres you own most</h2>
                <CountBars rows={summary.byGenre} empty="Books you own need a genre to appear here." />
              </section>
            </div>
          )}
        </>
      )}

      {/* Keys make the forms start fresh each time they open. */}
      {copySheet && <CopySheet key={copySheet.copy?.id ?? `new-${copySheet.bookId ?? ""}`} open onClose={() => setCopySheet(null)} copy={copySheet.copy} bookId={copySheet.bookId} onSaved={onNotice} />}
      {editionSheet && <EditionSheet key={editionSheet.edition?.id ?? "new"} open onClose={() => setEditionSheet(null)} edition={editionSheet.edition} bookId={editionSheet.bookId} onSaved={onNotice} />}
      {loanSheet && <LoanSheet key={loanSheet.loan?.id ?? `new-${loanSheet.mode}-${loanSheet.copyId ?? ""}`} open onClose={() => setLoanSheet(null)} mode={loanSheet.mode} loan={loanSheet.loan} copyId={loanSheet.copyId} onSaved={onNotice} />}
      {locationSheet && <LocationSheet key={locationSheet.location?.id ?? "new"} open onClose={() => setLocationSheet(null)} location={locationSheet.location} onSaved={onNotice} />}
      {wishSheet && <WishlistSheet key={wishSheet.item?.id ?? "new"} open onClose={() => setWishSheet(null)} item={wishSheet.item} onSaved={onNotice} />}
      {metaBook && <BookMetaSheet key={metaBook.id} open onClose={() => setMetaBook(null)} book={metaBook} onSaved={onNotice} />}
    </div>
  );
}
