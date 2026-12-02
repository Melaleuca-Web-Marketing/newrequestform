export const EMAIL_SEND_FROM_OPTIONS = [
  "Melaleuca - Melissa Charles",
  "Melaleuca - Darrin Johnson",
  "Martín Casariego",
  "Kendrick Hanny - Melaleuca",
  "Melaleuca - Cole Clinger",
  "Melaleuca - Kevin Sommer",
  "Melaleuca - Ben Lindberg",
  "Frank L. VanderSloot",
] as const;

export const CUSTOM_EMAIL_SEND_FROM = "__custom__";

export function getEmailSendFromSelection(value: string | null | undefined) {
  if (!value) return "";
  return EMAIL_SEND_FROM_OPTIONS.includes(value as (typeof EMAIL_SEND_FROM_OPTIONS)[number])
    ? value
    : CUSTOM_EMAIL_SEND_FROM;
}
