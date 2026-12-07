/**
 * One shelf size for every screen.
 *
 * Capacity is worked out in "reference pixels": the size a bookcase has on a desktop
 * (1088px wide). Every device uses that same capacity, so a shelf holds the same books on a
 * phone, tablet, laptop or desktop and a new bookcase is only started when all shelves are full.
 *
 * Narrower screens draw the bookcase smaller (--k for books, --kf for the frame and padding).
 * Books never shrink below MIN_BOOK_SCALE so they stay readable; a shelf that is wider than the
 * screen then scrolls sideways.
 */
export const CASE_REF = 1088; // bookcase width in reference px (desktop: 1152 page minus gutters)
export const MIN_BOOK_SCALE = 0.8; // smallest the books are drawn on a phone (1 = desktop size). 0.8 = the old phone size, so spine titles stay readable
export const FRAME = 18; // bookcase side panel
export const ROW_PAD = 16; // shelf row padding, each side
export const END_SPACER = 8;
/** Usable width of one shelf, in reference px. */
export const SHELF_CAPACITY = CASE_REF - FRAME * 2 - ROW_PAD * 2 - END_SPACER;
export const REF = { coverW: 112, coverH: 158, spineScale: 1.22, margin: 24 } as const;
