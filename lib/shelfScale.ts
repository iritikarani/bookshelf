/**
 * One shelf size for every screen.
 *
 * Capacity is worked out in "reference pixels": the size a bookcase has on a phone
 * (a ~390px screen). Wider screens don't get more room on a shelf; the whole bookcase is
 * scaled up instead (--k), so a shelf holds the same books on a phone, tablet, laptop or desktop.
 */
export const CASE_REF = 358; // bookcase width in reference px (390px phone minus the page gutters)
export const MAX_SCALE = 2.4; // widest a bookcase is drawn (CASE_REF * MAX_SCALE); centred beyond that
export const FRAME = 12; // bookcase side panel
export const ROW_PAD = 12; // shelf row padding, each side
export const END_SPACER = 8;
/** Usable width of one shelf, in reference px. */
export const SHELF_CAPACITY = CASE_REF - FRAME * 2 - ROW_PAD * 2 - END_SPACER;
export const REF = { coverW: 88, coverH: 126, spineScale: 0.98, margin: 16 } as const;
