"use client";

import { useEffect, useRef } from "react";
import { linesOf } from "@/lib/quotes";
import type { Book } from "@/lib/types";
import { BookCover } from "./BookCover";
import { XIcon } from "./Icons";
import { StarDisplay } from "./StarRating";

const STATUS = { read: "Finished", reading: "Reading now", to_read: "Want to read", dnf: "Didn’t finish" } as const;

/** A book taken off the shelf: the cover swings open onto a parchment page with your review. */
export function BookOpening({ book, onClose, onReadMore }: { book: Book; onClose: () => void; onReadMore: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const node = ref.current;
    node?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onCloseRef.current();
      if (e.key !== "Tab" || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>("button"));
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  const review = book.what_i_liked?.trim();
  const line = linesOf(book)[0]?.text;
  const about = book.short_description?.trim();

  return (
    <div className="opening" role="dialog" aria-modal="true" aria-label={book.title} ref={ref}>
      <div className="opening-shade" onClick={onClose} aria-hidden />
      <div className="opening-book">
        <article className="opening-page">
          <button type="button" className="opening-close" onClick={onClose} aria-label="Close book">
            <XIcon />
          </button>
          <header className="opening-head">
            <div className="opening-thumb">
              <BookCover book={book} />
            </div>
            <div className="min-w-0">
              <h2 className="opening-title">{book.title}</h2>
              {book.author && <p className="opening-author">{book.author}</p>}
              {book.status === "read" && book.rating ? (
                <p className="opening-rating">
                  <StarDisplay rating={book.rating} size={18} />
                  <span>{book.rating}/5</span>
                </p>
              ) : (
                <p className="opening-rating">{STATUS[book.status]}</p>
              )}
            </div>
          </header>
          <div className="opening-rule" aria-hidden>
            ✦
          </div>
          <div className="opening-text">
            {review ? (
              <p className="opening-review">{review}</p>
            ) : about ? (
              <p className="opening-review">{about}</p>
            ) : (
              !line && <p className="opening-empty">These pages are waiting for your thoughts.</p>
            )}
            {line && <blockquote>“{line}”</blockquote>}
          </div>
          <button type="button" className="opening-more" onClick={onReadMore} data-autofocus>
            {review ? "Read full review" : "Open my notes"} →
          </button>
        </article>
        {/* the front cover, hinged on the spine */}
        <div className="opening-cover" aria-hidden>
          <div className="opening-cover-front">
            <BookCover book={book} size="L" />
          </div>
          <div className="opening-cover-inside">
            <div className="opening-plate">
              <BookCover book={book} size="L" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
