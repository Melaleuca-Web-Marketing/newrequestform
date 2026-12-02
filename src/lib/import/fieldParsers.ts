/**
 * Small readers for the free-text answers people type into request forms. They are shared by the Word parsers, so
 * "save $8.00", "Save Up To $2.50" and "$31.00" all mean the same thing whichever template they came from.
 */

/** Text that is a form's empty-field prompt, not an answer. */
const PLACEHOLDER = /^(?:click|tap)(?:\s+or\s+tap)?(?:\s+here)?\s+to\s+enter\s+(?:a\s+date|text)\.?$|^choose\s+an\s+item\.?$/i;
/** Answers that mean "nothing here". */
const NOTHING = /^(?:n\/?a|na|none|no|-+|—|–|tbd)\.?$/i;

export const isPlaceholder = (text: string) => PLACEHOLDER.test(text.trim());

/** The answer, or "" when the cell holds a prompt or an explicit "N/A". */
export function answerOf(text: string): string {
  const value = text.replace(/ /g, " ").trim();
  return !value || isPlaceholder(value) || NOTHING.test(value) ? "" : value;
}

/** Comma, semicolon or line-break separated entries; empty and placeholder entries are dropped. */
export function splitList(text: string): string[] {
  return answerOf(text).split(/[,;\n]+/).map((item) => item.trim()).filter((item) => item && !isPlaceholder(item) && !NOTHING.test(item));
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function iso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

/**
 * A date as written on a US-style form: 11/1/2026 (month first), 2026-11-01, or "November 1, 2026".
 * `date` is null for blanks and prompts; `unreadable` is set when something was typed but is not a date.
 */
export function parseFormDate(text: string): { date: string | null; unreadable: boolean } {
  const value = answerOf(text);
  if (!value) return { date: null, unreadable: false };
  let m = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const date = iso(year, Number(m[1]), Number(m[2]));
    return { date, unreadable: !date };
  }
  m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const date = iso(Number(m[1]), Number(m[2]), Number(m[3]));
    return { date, unreadable: !date };
  }
  m = value.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
  if (m) {
    const month = MONTHS.findIndex((name) => name.startsWith(m![1].toLowerCase().slice(0, 3)));
    const date = month >= 0 ? iso(Number(m[3]), month + 1, Number(m[2])) : null;
    return { date, unreadable: !date };
  }
  return { date: null, unreadable: true };
}

/**
 * A savings call-out. One number in the text is the amount ("$31.00", "save $8.00", "Save Up To $2.50"); the wording is
 * kept when it is more than the bare number so a reviewer can see qualifiers like "up to". More than one number
 * ("$5 - $10") is not guessed at.
 */
export function parseSavingsText(text: string): { amount: number | null; text?: string; empty: boolean } {
  const value = answerOf(text);
  if (!value) return { amount: null, empty: true };
  const numbers = [...value.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?/g)].map((m) => Number(`${m[1].replace(/,/g, "")}${m[2] ? `.${m[2]}` : ""}`));
  const plain = /^[$€£]?\s*[\d,.]+\s*(?:[A-Za-z]{3})?$/.test(value);
  if (numbers.length === 1) return { amount: numbers[0], text: plain ? undefined : value, empty: false };
  return { amount: null, text: value, empty: false };
}

/**
 * Size of a product from its two form fields. The value field often repeats the unit ("3 productos", "15 ml"), so the
 * number is taken from it and the unit from the title field, falling back to the words after the number.
 */
export function splitUnit(titleText: string, valueText: string): { title: string; value: string } {
  const title = answerOf(titleText);
  const value = answerOf(valueText);
  const m = value.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!m) return { title, value };
  return { title: title || m[2].trim(), value: m[1] };
}

const strip = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Product tags written in Spanish, mapped to the app's stamp names. Only direct translations of the app's own list are
 * included; anything else is kept as written and flagged as unrecognised for the team to review.
 */
const STAMP_ALIASES: Record<string, string> = {
  nuevo: "New",
  nueva: "New",
  "por tiempo limitado": "Limited Time",
  "paquete de ahorro": "Savings Pack",
  "paquete de ahorros": "Savings Pack",
  "hasta agotar existencias": "While Supplies Last",
  "oferta especial": "Special Offer",
};

export function canonicalStamp(raw: string): string {
  const value = answerOf(raw);
  return value ? STAMP_ALIASES[strip(value)] ?? value : "";
}
