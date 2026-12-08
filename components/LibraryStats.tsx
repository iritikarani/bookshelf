"use client";

import { useMemo } from "react";
import { useLibrary } from "@/lib/library";
import { inventorySummary } from "@/lib/inventory";
import { todayISO } from "@/lib/date";
import type { Book } from "@/lib/types";

/**
 * Numbers about your library, each worked out from your books. "In your library" counts every
 * book you've added, whether you own it or just saved it. Owned, physical, ebook and audiobook
 * counts come from the copies you record in the Collection Manager, so they appear once you've
 * recorded some; until then they aren't shown rather than guessed.
 */
export function LibraryStats({ books, year }: { books: Book[]; year: number }) {
  const { collection, collectionReady } = useLibrary();
  const inv = useMemo(() => inventorySummary(books, collection, todayISO()), [books, collection]);
  const haveCopies = collectionReady && inv.physical + inv.ebooks + inv.audiobooks > 0;
  const s = useMemo(() => {
    const finished = books.filter((b) => b.status === "read");
    const withPages = finished.filter((b) => b.pages && b.pages > 0);
    return {
      total: books.length,
      thisYear: finished.filter((b) => b.date_finished?.startsWith(`${year}-`)).length,
      reading: books.filter((b) => b.status === "reading").length,
      toRead: books.filter((b) => b.status === "to_read").length,
      dnf: books.filter((b) => b.status === "dnf").length,
      favourites: books.filter((b) => b.favourite).length,
      pages: withPages.reduce((n, b) => n + (b.pages ?? 0), 0),
      noPages: finished.length - withPages.length,
    };
  }, [books, year]);

  const items: [string, string, string?][] = [
    ["In your library", s.total.toLocaleString()],
    [`Finished in ${year}`, String(s.thisYear)],
    ["Reading now", String(s.reading)],
    ["Want to read", String(s.toRead)],
    ["Didn’t finish", String(s.dnf)],
    ["Favourites", String(s.favourites)],
    ["Pages in finished books", s.pages.toLocaleString(), s.noPages ? `${s.noPages} finished ${s.noPages === 1 ? "book has" : "books have"} no page count` : undefined],
    ...(haveCopies
      ? ([
          ["Books you own", String(inv.booksOwned), `${books.length - inv.booksOwned} saved but not recorded as owned`],
          ["Physical copies", String(inv.physical)],
          ["Ebooks", String(inv.ebooks)],
          ["Audiobooks", String(inv.audiobooks)],
        ] as [string, string, string?][])
      : []),
  ];

  return (
    <section aria-labelledby="lib-stats" className="rounded-3xl bg-paper/80 p-5 ring-1 ring-line/70 md:p-6">
      <h2 id="lib-stats" className="font-serif text-2xl">
        Your library in numbers
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        {items.map(([label, value, note]) => (
          <div key={label}>
            <dd className="num text-2xl font-medium">{value}</dd>
            <dt className="mt-0.5 text-xs uppercase tracking-wider text-ink-soft">{label}</dt>
            {note && <p className="mt-0.5 text-xs text-ink-soft">{note}</p>}
          </div>
        ))}
      </dl>
    </section>
  );
}
