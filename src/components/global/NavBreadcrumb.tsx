"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

export function NavBreadcrumb() {
  const pathname = usePathname();
  const requestMatch = pathname.match(/^\/workRequest\/([^/]+)/);

  if (!requestMatch) return null;

  const requestId = decodeURIComponent(requestMatch[1]);

  return (
    <div className="hidden min-w-0 items-center gap-1.5 border-l pl-4 text-sm text-muted-foreground md:flex">
      <Link href="/" className="shrink-0 font-medium transition-colors hover:text-foreground">
        Dashboard
      </Link>
      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">Request #{requestId}</span>
    </div>
  );
}
