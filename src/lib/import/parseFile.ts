import ExcelJS from "exceljs";
import JSZip from "jszip";
import { detectFormat, FORMAT_LABEL, type Detection } from "./detect";
import { AUTO_PROFILE, getImportProfile, profileForFormat, type ImportProfile, type ImportSource, type ParsedEntity } from "./profiles";

export type ParseFileResult =
  | { ok: true; profile: ImportProfile; detection: Detection; entities: ParsedEntity[] }
  | { ok: false; error: string; detection?: Detection };

async function openSource(data: Buffer, kind: Detection["container"]): Promise<ImportSource | null> {
  if (kind === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(data as unknown as ArrayBuffer);
    return { kind: "xlsx", workbook };
  }
  if (kind === "json") {
    const text = data.toString("utf8");
    if (text.length > 5_000_000) throw new Error("This file is too large to import.");
    return { kind: "json", text };
  }
  if (kind === "docx") {
    const document = (await JSZip.loadAsync(data)).file("word/document.xml");
    if (!document) return null;
    const documentXml = await document.async("string");
    if (documentXml.length > 5_000_000) throw new Error("This Word document is too large to import.");
    return { kind: "docx", documentXml };
  }
  return null;
}

/**
 * Identify a file's format, pick the profile that reads it, and parse it. With the AUTO profile the choice is made by
 * structure (see detect.ts); an explicit profile id skips that choice but still checks the file type.
 */
export async function parseImportFile(data: Buffer, fileName: string, folder: string, profileId: string = AUTO_PROFILE): Promise<ParseFileResult> {
  const detection = await detectFormat(data);
  let profile: ImportProfile | undefined;
  if (profileId === AUTO_PROFILE) {
    profile = profileForFormat(detection.format);
    if (!profile) {
      if (detection.format === "UNKNOWN") {
        const closest = detection.alternatives[0];
        return { ok: false, detection, error: `${detection.reason ?? "This does not match a known request template."}${closest ? ` Closest match: ${FORMAT_LABEL[closest.format]} (${Math.round(closest.confidence * 100)}%).` : ""}` };
      }
      return { ok: false, detection, error: `Recognised as ${FORMAT_LABEL[detection.format]}, but importing that format is not supported yet.` };
    }
  } else {
    profile = getImportProfile(profileId);
    if (!profile) return { ok: false, detection, error: `Unknown import profile "${profileId}".` };
    if (!profile.kinds.includes(detection.container as ImportSource["kind"])) {
      return { ok: false, detection, error: `${profile.label} reads ${profile.kinds.map((k) => (k === "xlsx" ? "Excel" : "Word")).join(" or ")} files, but this file is ${detection.reason ? "not readable" : detection.container}.` };
    }
  }
  try {
    const source = await openSource(data, detection.container);
    if (!source) return { ok: false, detection, error: "This file could not be opened." };
    const entities = profile.parse(source, { fileName, folder });
    // The detector found a clear winner only some of the time; say so when it was close.
    if (profileId === AUTO_PROFILE && detection.ambiguous) {
      const other = detection.alternatives[0];
      for (const entity of entities) {
        entity.issues.push({ severity: "warning", field: "format", message: `The request format was a close call (${FORMAT_LABEL[detection.format]} vs ${other ? FORMAT_LABEL[other.format] : "another"}); check the parsed content.` });
      }
    }
    return { ok: true, profile, detection, entities };
  } catch (error) {
    return { ok: false, detection, error: error instanceof Error ? error.message : "Could not read this file." };
  }
}
