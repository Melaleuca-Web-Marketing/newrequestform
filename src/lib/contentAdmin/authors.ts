/** The content authors a build can be assigned to, in the order they are offered. Add or remove a name here as the team changes. */
export const CONTENT_AUTHORS = [
  "Abraham Reyes",
  "Alma Hansen",
  "Andreas Fuezy",
  "Angel Pureco",
  "Brandee Duncan",
  "Camille Nicholas",
  "Christian Guevara Landaverde",
  "Dallas Taylor",
  "Fay Doten",
  "Jeff Torres",
  "Juan Orozco",
  "Nicholas Nelson",
  "Sam Lai",
  "Travis Nielsen",
] as const;

/**
 * What the author dropdown offers: the team, plus the SKU's current author when it is not one of them (a name typed before this list
 * existed), so opening the dropdown never silently loses an assignment.
 */
export function ownerOptions(current: string): string[] {
  const known: string[] = [...CONTENT_AUTHORS];
  const name = current.trim();
  return name && !known.includes(name) ? [...known, name] : known;
}

/** "Jeff Torres" -> "JT"; one name gives its first two letters. */
export function ownerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
}
