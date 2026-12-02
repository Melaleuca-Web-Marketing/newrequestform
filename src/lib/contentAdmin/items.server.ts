import { getContentSkus } from "./data.server";
import { getImportBuildItems } from "./importBuild.server";
import type { ContentSku } from "./types";

/** Every row of the build sheet: SKUs from the request form and accepted imports, in one list. */
export async function getContentItems(): Promise<ContentSku[]> {
  const [form, imported] = await Promise.all([getContentSkus(), getImportBuildItems()]);
  return [...form, ...imported];
}
