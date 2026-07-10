import type { Prisma } from "@prisma/client";

export type WorkRequestContactInput = {
  name?: string | null;
  email: string;
};

export type WorkRequestAccessContact = {
  email: string;
};

export type WorkRequestAccessRecord = {
  requesterEmail?: string | null;
  requesterEmailNormalized?: string | null;
  contacts?: WorkRequestAccessContact[];
};

export function normalizeAccessEmail(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

function parseContactEntry(value: string): WorkRequestContactInput | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const angleMatch = trimmed.match(/^(.*?)<([^<>@\s]+@[^<>@\s]+)>$/);
  const rawEmail = angleMatch ? angleMatch[2] : trimmed;
  const emailMatch = rawEmail.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const email = normalizeAccessEmail(emailMatch?.[0]);

  if (!email) return null;

  const name = angleMatch?.[1]?.trim().replace(/^["']|["']$/g, "") || null;
  return { name, email };
}

export function parseWorkRequestContacts(value: unknown): WorkRequestContactInput[] {
  const entries = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\n,;]+/)
      : [];

  const contacts = new Map<string, WorkRequestContactInput>();

  entries.forEach((entry) => {
    if (typeof entry === "string") {
      const parsed = parseContactEntry(entry);
      if (parsed) contacts.set(parsed.email, parsed);
      return;
    }

    if (!entry || typeof entry !== "object") return;
    const candidate = entry as Partial<WorkRequestContactInput>;
    const email = normalizeAccessEmail(candidate.email);
    if (!email) return;
    contacts.set(email, {
      name: typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.trim() : null,
      email,
    });
  });

  return Array.from(contacts.values());
}

export function formatWorkRequestContacts(contacts: WorkRequestContactInput[]) {
  return contacts
    .map((contact) => (contact.name ? `${contact.name} <${contact.email}>` : contact.email))
    .join("\n");
}

export function workRequestVisibilityWhere(
  currentUserEmail: string,
  canViewAllRequests = false
): Prisma.WorkRequestWhereInput | undefined {
  if (canViewAllRequests) return undefined;

  const email = normalizeAccessEmail(currentUserEmail);
  if (!email) return { id: -1 };

  return {
    OR: [
      { requesterEmailNormalized: email },
      { contacts: { some: { email } } },
    ],
  };
}

export function canAccessWorkRequest(
  request: WorkRequestAccessRecord,
  currentUserEmail: string,
  canViewAllRequests = false
) {
  if (canViewAllRequests) return true;

  const email = normalizeAccessEmail(currentUserEmail);
  if (!email) return false;

  return (
    normalizeAccessEmail(request.requesterEmailNormalized || request.requesterEmail) === email ||
    Boolean(request.contacts?.some((contact) => normalizeAccessEmail(contact.email) === email))
  );
}
