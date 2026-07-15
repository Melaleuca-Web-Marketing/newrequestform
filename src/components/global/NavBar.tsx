import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { UserProfileMenu } from "@/components/global/UserProfileMenu";
import NavLinks from "@/components/global/NavLinks";
import { FeedbackDialog } from "@/components/global/FeedbackDialog";
import { NavBreadcrumb } from "@/components/global/NavBreadcrumb";

export default function NavBar() {
  return (
    <nav className="border-b bg-card shadow-sm sticky top-0 z-50 w-full px-6 py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-md transition-opacity hover:opacity-80"
          >
            <div className="bg-primaryCol rounded-md p-1.5">
              <LayoutDashboard className="h-4 w-4 text-white" />
            </div>
            <h1 className="text-base font-semibold tracking-tight">
              <span className="text-primaryCol">Melaleuca</span>{" "}
              <span className="text-foreground">Request Form</span>
            </h1>
          </Link>
          <NavBreadcrumb />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <NavLinks />
          <FeedbackDialog />
          <UserProfileMenu />
        </div>
      </div>
    </nav>
  );
}
