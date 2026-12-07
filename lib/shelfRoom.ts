import { PILE_MAX, spineWidthPx } from "@/components/BookSpine";
import { decorSpec } from "@/components/Decor";
import { heightFactor } from "./covers";
import { REF, SHELF_CAPACITY } from "./shelfScale";
import type { BookDisplay, Shelf, ShelfItem } from "./types";

/** Matches the gap between items on a shelf row (gap-[3px]). */
const GAP = 3;

interface Metrics {
  coverW: number;
  coverH: number;
  spineScale: number;
  /** Side margins around face-out covers and objects (mx-2, md:mx-3). */
  margin: number;
}

const metrics = (): Metrics => REF;

function bookWidth(display: BookDisplay, pages: number | null, m: Metrics): number {
  if (display === "cover") return m.coverW + m.margin;
  if (display === "stack") return m.coverH * heightFactor(pages) + 8; // lying flat, with the pile's padding
  const spine = spineWidthPx(pages) * m.spineScale;
  return display === "lean" ? spine + m.coverH * heightFactor(pages) * 0.16 : spine;
}

function itemWidth(item: ShelfItem, m: Metrics): number {
  if (item.type === "book") return bookWidth(item.book.display, item.book.pages, m);
  const d = decorSpec(item.decor.kind);
  return m.coverH * d.h * (d.viewBox[0] / d.viewBox[1]) + m.margin;
}

/** Width of a whole shelf row. Flat books pile up, so a pile only takes the room of its longest book. */
function rowWidth(items: ShelfItem[], m: Metrics): number {
  let total = 0;
  let pile = 0;
  let pileW = 0;
  for (const it of items) {
    const flat = it.type === "book" && it.book.display === "stack";
    if (flat && pile > 0 && pile < PILE_MAX) {
      const w = itemWidth(it, m);
      total += Math.max(0, w - pileW);
      pileW = Math.max(pileW, w);
      pile += 1;
      continue;
    }
    pile = flat ? 1 : 0;
    pileW = itemWidth(it, m);
    total += pileW + GAP;
  }
  return total;
}

/**
 * How much of a shelf is really taken, read from the shelf as drawn on screen and converted to
 * reference px (see shelfScale). This is exact for the books already there, whatever the screen.
 * Null when the shelf isn't on screen (another tab), so the caller falls back to the estimate.
 */
function renderedWidth(shelfId: string): number | null {
  try {
    const row = document.querySelector<HTMLElement>(`[data-shelf-row="${CSS.escape(shelfId)}"]`);
    const wall = row?.closest<HTMLElement>(".fit-wall");
    const end = row?.querySelector<HTMLElement>(".shelf-end");
    if (!row || !wall || !end) return null;
    const k = parseFloat(getComputedStyle(wall).getPropertyValue("--k")) || 1;
    const cs = getComputedStyle(row);
    const r = row.getBoundingClientRect();
    const origin = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) - row.scrollLeft;
    const content = end.getBoundingClientRect().right - origin - end.getBoundingClientRect().width;
    return content > 0 ? content / k : null;
  } catch {
    return null;
  }
}

export type Placement = { shelfId: string } | { newBookcase: true };

/**
 * Where a new book goes. The chosen shelf if it has room; otherwise the next shelf down with
 * room, then any shelf above; when every shelf is full, a new bookcase.
 */
export function placeBook(shelves: Shelf[], itemsByShelf: Map<string, ShelfItem[]>, chosenId: string, display: BookDisplay, pages: number | null): Placement {
  const m = metrics();
  const width = SHELF_CAPACITY;
  const need = bookWidth(display, pages, m);
  const i = Math.max(0, shelves.findIndex((s) => s.id === chosenId));
  const order = [...shelves.slice(i), ...shelves.slice(0, i)];
  for (const s of order) {
    const items = itemsByShelf.get(s.id) ?? [];
    const used = renderedWidth(s.id) ?? rowWidth(items, m);
    if (width - used >= need) return { shelfId: s.id };
  }
  return { newBookcase: true };
}
