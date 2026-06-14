import { QA_STEP } from "../context";
import type { QaCheck, QaContext, QaFinding } from "../types";
import { normalizeSku, splitPaths, unquote } from "./helpers";

const UNC_PREFIX = "\\\\melaleuca.net\\";
const IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".tif", ".tiff", ".psd"];
const PACKAGING_EXTS = [...IMAGE_EXTS, ".ai", ".pdf", ".indd"];

interface PathEntry {
  raw: string;
  field: string;
  kind: "image" | "packaging";
}

/** Collect every path the user entered, respecting the CA toggles. */
function collectPaths(ctx: QaContext): PathEntry[] {
  const entries: PathEntry[] = [];
  const add = (value: string | undefined, field: string, kind: PathEntry["kind"]) => {
    for (const raw of splitPaths(value)) entries.push({ raw, field, kind });
  };

  add(ctx.data.imageHeroPathUS, "imageHeroPathUS", "image");
  add(ctx.data.imageGlamourPathsUS, "imageGlamourPathsUS", "image");
  add(ctx.data.labelPackagingPathUS, "labelPackagingPathUS", "packaging");

  if (ctx.cultures.includes("enCA")) {
    if (ctx.separateCAImages) {
      add(ctx.data.imageHeroPathCA, "imageHeroPathCA", "image");
      add(ctx.data.imageGlamourPathsCA, "imageGlamourPathsCA", "image");
    }
    add(ctx.data.labelPackagingPathCA, "labelPackagingPathCA", "packaging");
  }

  return entries;
}

function hasExt(path: string, exts: string[]): boolean {
  const lower = path.toLowerCase();
  return exts.some((ext) => lower.endsWith(ext));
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

/** Main SKU not present in the comma-separated imageSkusUS list → warning. */
export const mainSkuNotInImageList: QaCheck = {
  id: "imagePaths.mainSkuNotInImageList",
  run: (ctx) => {
    const main = normalizeSku(ctx.data.skuNumber ?? "");
    const list = (ctx.data.imageSkusUS ?? "").trim();
    if (!main || !list) return [];
    const listed = list.split(/[\s,]+/).map(normalizeSku).filter(Boolean);
    if (listed.includes(main)) return [];
    return [
      {
        checkId: "imagePaths.mainSkuNotInImageList",
        severity: "warning",
        message: `This SKU (${ctx.data.skuNumber}) isn't in the image SKU list.`,
        detail: "List every SKU that should appear in the product image.",
        stepIndex: QA_STEP.Images,
        field: "imageSkusUS",
      },
    ];
  },
};

/** Path lacks an expected file extension for its field → info. */
export const badExtension: QaCheck = {
  id: "imagePaths.badExtension",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    const bad: string[] = [];
    for (const entry of collectPaths(ctx)) {
      const path = unquote(entry.raw);
      const exts = entry.kind === "packaging" ? PACKAGING_EXTS : IMAGE_EXTS;
      if (path && !hasExt(path, exts)) bad.push(path);
    }
    if (bad.length) {
      findings.push({
        checkId: "imagePaths.badExtension",
        severity: "info",
        message: `${bad.length} file path${bad.length === 1 ? "" : "s"} don't end in an expected file type.`,
        detail: `Expected image (${IMAGE_EXTS.join(", ")}) or artwork (.ai, .pdf, .indd) files. First: ${bad[0]}`,
        stepIndex: QA_STEP.Images,
      });
    }
    return findings;
  },
};
