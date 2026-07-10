import { ModeToggle } from "../ui/themeswitch";
import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { UserProfileMenu } from "@/components/global/UserProfileMenu";
import NavLinks from "@/components/global/NavLinks";
import { FeedbackDialog } from "@/components/global/FeedbackDialog";

export default function NavBar() {
  return (
    <nav className="border-b bg-card shadow-sm sticky top-0 z-50 px-6 py-3 w-full flex justify-between items-center">
      <Link
        href="/"
        className="flex items-center gap-2 rounded-md transition-opacity hover:opacity-80"
      >
        <div className="bg-primaryCol rounded-md p-1.5">
          <LayoutDashboard className="h-4 w-4 text-white" />
        </div>
        <h1 className="text-base font-semibold tracking-tight">
          <span className="text-primaryCol">Melaleuca</span>{" "}
          <span className="text-foreground">Request Form</span>
        </h1>
      </Link>
      <div className="flex items-center gap-2">
        <NavLinks />
        <FeedbackDialog />
        <UserProfileMenu />
        <ModeToggle />
      </div>
    </nav>
  );
}
