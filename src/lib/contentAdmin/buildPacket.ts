/**
 * What to enter in the CMS for one request, in the order the CMS asks for it: the Product Family first, then the SKU page (country-wide
 * fields, then each language), then Facets & Refiners, then media and the stamp. Each row names the CMS field, the value to enter, and
 * (when it maps to a checklist step) the step it belongs to, so the build view can show initials and the CMS check beside it.
 * Built on the server from the parsed request; the rules come from docs/cms-sku-build-guide.md.
 */
export interface PacketRow {
  /** The CMS field's own name ("Product Name", "Pack Savings", "Tips & Tricks"). */
  field: string;
  /** The value to enter. Empty when the row is an instruction only. */
  value: string;
  /** The checklist step this row belongs to (copy.enUS, savings.enCA, hidden, stamp, facets, ...). */
  step?: string;
  /** A short instruction or caveat shown under the value. */
  note?: string;
  /** Worth copying but not required in the CMS (for example the long description, which is built in Sitecore). */
  optional?: boolean;
  /** Something the request does not say and a person has to confirm. */
  confirm?: boolean;
}
export interface PacketSection {
  id: string;
  title: string;
  /** Where in the CMS this is entered. */
  where: string;
  rows: PacketRow[];
}
export interface BuildPacket {
  /** Plain name of the SKU type this packet was built for. */
  typeLabel: string;
  /** The few rules that matter most for this type. */
  rules: string[];
  sections: PacketSection[];
}

/** The CMS file name for a SKU image: global/products/<sku>h-01-enus.png (h-01 is the hero, h-02 and up are glamour images). */
export const heroFileName = (sku: string, culture = "enus", index = 1, ext = "png") => `global/products/${sku}h-${String(index).padStart(2, "0")}-${culture}.${ext}`;
