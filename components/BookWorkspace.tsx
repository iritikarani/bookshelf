"use client";

import { useState } from "react";
import { detailsOf } from "@/lib/journal";
import { useLibrary } from "@/lib/library";
import type { Book } from "@/lib/types";
import { BookNotesPanel, ReviewDetailsForm, ReviewDetailsSummary } from "./JournalNotes";

/**
 * The owner's workspace under a book: the private review details and notes. Rendered only for your own books
 * (never on a public shelf, never for example books), so nothing private can leak through it.
 */
export function BookWorkspace({ book }: { book: Book; onOpenBook?: (b: Book) => void }) {
  const lib = useLibrary();
  const [editingDetails, setEditingDetails] = useState(false);
  const details = detailsOf(book.id, lib.reviewDetails);

  return (
    <div className="mt-6 space-y-6">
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
    </div>
  );
}
