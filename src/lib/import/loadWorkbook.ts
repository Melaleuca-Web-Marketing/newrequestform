import ExcelJS from "exceljs";
import JSZip from "jszip";

/**
 * Open an Excel workbook, including ones ExcelJS cannot read as written. Some tools (web exports, the Open XML SDK) write every
 * XML element with a namespace prefix (`<x:workbook xmlns:x="...">` instead of `<workbook xmlns="...">`). Excel reads these without
 * trouble, but ExcelJS fails on them ("Cannot read properties of undefined (reading 'sheets')"), so a request saved that way could
 * not be imported at all. The prefix is a spelling of the same document, so it is rewritten to the default namespace and the
 * workbook is read again. A file that is genuinely broken still fails, with the original error.
 */

/** The XML parts of a workbook that carry the spreadsheet namespaces. */
const PART = /\.(xml|rels)$/i;
const SPREADSHEET_NAMESPACE = /spreadsheetml\/2006\/main|package\/2006\/(relationships|content-types)/;
const SPREADSHEET_ROOTS = /^(workbook|worksheet|sst|styleSheet|Relationships|Types|comments|table|externalLink|calcChain)$/;

/** Rewrite one part so its root element's prefix becomes the default namespace; parts without such a prefix are returned unchanged. */
export function removeRootPrefix(xml: string): string {
  const root = xml.match(/^﻿?\s*(?:<\?xml[^>]*\?>\s*)?<([A-Za-z_][\w.-]*):([A-Za-z_][\w.-]*)\b([^>]*)>/);
  if (!root) return xml;
  const prefix = root[1];
  // Only the spreadsheet's own parts are rewritten: a prefix declared on the root, for the spreadsheet, relationship or content-type
  // namespace, on a root that is one of the workbook's. Other parts are prefixed by design (<a:theme>, <cp:coreProperties>) and
  // ExcelJS reads them that way; and a root that already has a default namespace is left alone, since rewriting would change it.
  const declaration = new RegExp(`\\sxmlns:${prefix}="([^"]+)"`);
  const namespace = root[3].match(declaration)?.[1];
  if (!namespace || /\sxmlns="/.test(root[3]) || !SPREADSHEET_NAMESPACE.test(namespace) || !SPREADSHEET_ROOTS.test(root[2])) return xml;
  return xml
    .replace(new RegExp(`<(/?)${prefix}:`, "g"), "<$1")
    .replace(declaration, ` xmlns="${namespace}"`);
}

/** The workbook's bytes with every prefixed part rewritten, or null when nothing needed rewriting. */
async function normalise(data: Buffer): Promise<Buffer | null> {
  const zip = await JSZip.loadAsync(data);
  let changed = false;
  for (const name of Object.keys(zip.files)) {
    if (zip.files[name].dir || !PART.test(name)) continue;
    const before = await zip.file(name)!.async("string");
    const after = removeRootPrefix(before);
    if (after !== before) {
      zip.file(name, after);
      changed = true;
    }
  }
  return changed ? zip.generateAsync({ type: "nodebuffer" }) : null;
}

export async function loadWorkbook(data: Buffer | ArrayBuffer): Promise<ExcelJS.Workbook> {
  const bytes = Buffer.from(data as ArrayBuffer);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
    return workbook;
  } catch (original) {
    let fixed: Buffer | null = null;
    try {
      fixed = await normalise(bytes);
    } catch {
      fixed = null;
    }
    if (!fixed) throw original;
    const retry = new ExcelJS.Workbook();
    try {
      await retry.xlsx.load(fixed as unknown as ArrayBuffer);
    } catch {
      throw original;
    }
    return retry;
  }
}
