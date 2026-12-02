import Link from "next/link";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import { getContentItems } from "@/lib/contentAdmin/items.server";
import ContentDashboard from "@/components/contentAdmin/ContentDashboard";

export const dynamic = "force-dynamic";

export default async function ContentAdminPage() {
  if (!(await getCurrentRequestAccess()).canViewAllRequests) {
    return <main className="mx-auto max-w-3xl space-y-4 p-8">
      <h1 className="text-2xl font-semibold">Content Admin</h1>
      <p>This section is available to configured request administrators. Contact your app administrator if you need access.</p>
      <Link href="/" className="underline">Return to your requests</Link>
    </main>;
  }
  return <ContentDashboard initialItems={await getContentItems()} />;
}
