/**
 * Split plain text into candidate words for spell-checking. Pure and
 * isomorphic. Filters out tokens that aren't worth checking:
 *  - all-caps acronyms (SKU, USA)
 *  - tokens containing digits (60113, V2)
 *  - very short tokens (< 3 chars)
 * Apostrophes inside words are kept ("skin's"); surrounding punctuation is not.
 */
export function tokenizeWords(text: string): string[] {
  if (!text) return [];

  const rawTokens = text.match(/[A-Za-z]+(?:'[A-Za-z]+)*/g) ?? [];

  return rawTokens.filter((token) => {
    if (token.length < 3) return false;
    if (/\d/.test(token)) return false;
    // All-caps (2+ letters) → acronym, skip.
    if (token.length > 1 && token === token.toUpperCase()) return false;
    return true;
  });
}
