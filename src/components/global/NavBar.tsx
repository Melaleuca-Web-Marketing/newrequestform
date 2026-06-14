import { ModeToggle } from "../ui/themeswitch";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LayoutDashboard } from "lucide-react";
import { UserProfileMenu } from "@/components/global/UserProfileMenu";

export default function NavBar() {
  return (
    <nav className="border-b bg-card shadow-sm sticky top-0 z-50 px-6 py-3 w-full flex justify-between items-center">
      <Link href="/" className="flex items-center gap-2">
        <div className="bg-primaryCol rounded-md p-1.5">
          <LayoutDashboard className="h-4 w-4 text-white" />
        </div>
        <h1 className="text-base font-semibold tracking-tight">
          <span className="text-primaryCol">Melaleuca</span>{" "}
          <span className="text-foreground">Request Form</span>
        </h1>
      </Link>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/">Dashboard</Link>
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/brand-dictionary">Dictionary</Link>
        </Button>
        <UserProfileMenu />
        <ModeToggle />
      </div>
    </nav>
  );
}
