import Image from "next/image";
import type { ReactNode } from "react";

import type { FlagInfo } from "@/lib/flags";
import { cn } from "@/lib/utils";

export function FlagLabel({
  flag,
  children,
  className,
}: {
  flag?: FlagInfo | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      {flag ? (
        <Image
          src={flag.src}
          alt=""
          width={20}
          height={14}
          className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-border/70"
        />
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  );
}
