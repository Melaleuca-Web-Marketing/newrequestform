import { QA_STEP } from "../context";
import type { QaCheck, QaContext } from "../types";
import { splitPaths, unquote } from "./helpers";

const UNC_PREFIX = "\\\\melaleuca.net\\";

interface PathEntry {
  raw: string;
}

/** Collect every path the user entered, respecting the CA toggles. */
function collectPaths(ctx: QaContext): PathEntry[] {
  const entries: PathEntry[] = [];
  const add = (value: string | undefined) => {
    for (const raw of splitPaths(value)) entries.push({ raw });
  };

  add(ctx.data.imageHeroPathUS);
  add(ctx.data.imageGlamourPathsUS);
  add(ctx.data.labelPackagingPathUS);

  if (ctx.cultures.includes("enCA")) {
    if (ctx.separateCAImages) {
      add(ctx.data.imageHeroPathCA);
      add(ctx.data.imageGlamourPathsCA);
    }
    add(ctx.data.labelPackagingPathCA);
  }

  return entries;
}

/** Path doesn't point at the shared \\melaleuca.net\ network location → warning. */
export const notUnc: QaCheck = {
  id: "imagePaths.notUnc",
  run: (ctx) => {
    const bad = collectPaths(ctx)
      .map((e) => unquote(e.raw))
      .filter((p) => p && !p.toLowerCase().startsWith(UNC_PREFIX.toLowerCase()));
    if (!bad.length) return [];
    return [
      {
        checkId: "imagePaths.notUnc",
        severity: "warning",
        message: `${bad.length} file path${bad.length === 1 ? "" : "s"} aren't on the shared network drive.`,
        detail: `Designers may not be able to reach local or OneDrive paths. Use \\\\melaleuca.net\\… paths. First: ${bad[0]}`,
        stepIndex: QA_STEP.Images,
      },
    ];
  },
};

/** Path wrapped in surrounding quotes (Windows "Copy as path") → warning. */
export const wrappedInQuotes: QaCheck = {
  id: "imagePaths.wrappedInQuotes",
  run: (ctx) => {
    const quoted = collectPaths(ctx).filter((e) => {
      const t = e.raw.trim();
      return t.length >= 2 && t.startsWith('"') && t.endsWith('"');
    });
    if (!quoted.length) return [];
    return [
      {
        checkId: "imagePaths.wrappedInQuotes",
        severity: "warning",
        message: `${quoted.length} file path${quoted.length === 1 ? "" : "s"} are wrapped in quotation marks.`,
        detail: 'Remove the surrounding " characters (Windows adds them with "Copy as path").',
        stepIndex: QA_STEP.Images,
      },
    ];
  },
};
