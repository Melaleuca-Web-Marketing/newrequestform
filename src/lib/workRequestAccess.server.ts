import { cookies } from "next/headers";
import prisma from "../../lib/prisma";
import { USER_PROFILE_EMAIL_COOKIE } from "@/lib/userPreferences";
import { canAccessWorkRequest, normalizeAccessEmail } from "@/lib/workRequestAccess";

function adminEmailSet() {
  return new Set(
    (process.env.WORK_REQUEST_ADMIN_EMAILS ?? "")
      .split(/[\n,;]+/)
      .map((email) => normalizeAccessEmail(email))
      .filter(Boolean)
  );
}

export function isAdminRequestProfileEmail(email: string) {
  const normalizedEmail = normalizeAccessEmail(email);
  return Boolean(normalizedEmail && adminEmailSet().has(normalizedEmail));
}

export async function getCurrentRequestProfileEmail() {
  const cookieStore = await cookies();
  return normalizeAccessEmail(cookieStore.get(USER_PROFILE_EMAIL_COOKIE)?.value);
}

export async function getCurrentRequestAccess() {
  const email = await getCurrentRequestProfileEmail();
  return {
    email,
    canViewAllRequests: isAdminRequestProfileEmail(email),
  };
}

export async function canAccessWorkRequestId(workRequestId: number) {
  const currentAccess = await getCurrentRequestAccess();
  if (currentAccess.canViewAllRequests) return true;
  if (!currentAccess.email) return false;

  const workRequest = await prisma.workRequest.findUnique({
    where: { id: workRequestId },
    select: {
      requesterEmail: true,
      requesterEmailNormalized: true,
      contacts: { select: { email: true } },
    },
  });

  return Boolean(
    workRequest &&
      canAccessWorkRequest(
        workRequest,
        currentAccess.email,
        currentAccess.canViewAllRequests
      )
  );
}
