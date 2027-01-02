const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth", "Thirteenth", "Fourteenth", "Fifteenth", "Sixteenth", "Seventeenth", "Eighteenth", "Nineteenth", "Twentieth"];

/** The name an unnamed shelf gets for its place from the top (1 = first). */
export function ordinalShelfName(n: number): string {
  if (ORDINALS[n - 1]) return `${ORDINALS[n - 1]} shelf`;
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix} shelf`;
}

const OLD_PLAIN = ["top shelf", "middle shelf", "bottom shelf"];
const AUTO = new RegExp(`^((${ORDINALS.join("|")}|\\d+(st|nd|rd|th)) shelf|shelf \\d+)$`, "i");

/** A name the app gave ("Top shelf", "Fourth shelf"), not one the reader chose. These stay off the wood. */
export const isAutoShelfName = (name: string) => OLD_PLAIN.includes(name.trim().toLowerCase()) || AUTO.test(name.trim());
