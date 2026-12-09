const OFFICE_FILE = /\.(docx?|xlsx?|xlsm|pptx?)$/i;

/**
 * The address to open for a link to the original. A direct link to an Office file in SharePoint downloads it; adding web=1 opens it in
 * Word or Excel for the web instead. Any other link is returned as it is.
 */
export function openableOriginalLink(link: string): string {
  try {
    const url = new URL(link);
    if (!url.hostname.toLowerCase().endsWith(".sharepoint.com") || !OFFICE_FILE.test(url.pathname) || url.searchParams.has("web")) return link;
    url.searchParams.set("web", "1");
    return url.toString();
  } catch {
    return link;
  }
}
