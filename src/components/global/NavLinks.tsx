"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Dashboard", match: (p: string) => p === "/" || p.startsWith("/workRequest") || p.startsWith("/workItems") },
  { href: "/brand-dictionary", label: "Brand Dictionary", match: (p: string) => p.startsWith("/brand-dictionary") },
];

export default function NavLinks({ showContentAdmin = false }: { showContentAdmin?: boolean }) {
  const pathname = usePathname();
  return (
    <>
      {[...LINKS, ...(showContentAdmin ? [{ href: "/content-admin", label: "Content Admin", match: (p: string) => p.startsWith("/content-admin") }] : [])].map((link) => {
        const active = link.match(pathname);
        return (
          <Button
            key={link.href}
            variant="ghost"
            size="sm"
            asChild
            className={cn(active && "bg-muted text-foreground font-semibold")}
          >
            <Link href={link.href} aria-current={active ? "page" : undefined}>
              {link.label}
            </Link>
          </Button>
        );
      })}
    </>
  );
}
