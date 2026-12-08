"use client";

import { Input } from "@/components/ui/input";
import { DESCRIPTION_MODES, ISSUE_TYPES, categoryWarning, type BuildDetails } from "@/lib/contentAdmin/buildSheet";
import type { ContentSku } from "@/lib/contentAdmin/types";

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
export default function BuildDetailsFields({ value, item, disabled, onChange }: {
  value: BuildDetails; item: ContentSku; disabled: boolean; onChange: (value: BuildDetails) => void;
}) {
  const field = <K extends keyof BuildDetails>(key: K, next: BuildDetails[K]) => onChange({ ...value, [key]: next });
  return <section className="space-y-4 rounded-lg border p-4" aria-label="Spreadsheet build fields">
    <h3 className="font-semibold">SKU build details</h3>
    <p className="text-xs text-muted-foreground">SKU setup issues refer to Web Sales Channels, Price, Points, or Kit Details. CMS language checkoffs record entry of the product name and description.</p>
    <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1 text-sm">SKU validation result<select className={selectClass} value={value.issueStatus} onChange={(e) => onChange({ ...value, issueStatus: e.target.value as BuildDetails["issueStatus"], ...(e.target.value === "PASSED" ? { issueTypes: [] } : {}) })}><option value="UNCHECKED">Not checked</option><option value="PASSED">No issues · Test passed</option><option value="CONFLICT">Issue found</option></select></label>
      <label className="space-y-1 text-sm">ADO user story<Input placeholder={item.source.adoStory || "User story number or link"} maxLength={500} value={value.adoStory} onChange={(e) => field("adoStory", e.target.value)} /><span className="text-xs text-muted-foreground">Blank uses the story linked to the request.</span></label>
      <fieldset className="space-y-2 sm:col-span-2"><legend className="mb-2 text-sm">Issue type</legend><div className="flex flex-wrap gap-4">{ISSUE_TYPES.map((type) => <label key={type} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={value.issueTypes.includes(type)} disabled={disabled || value.issueStatus !== "CONFLICT"} onChange={(e) => field("issueTypes", e.target.checked ? [...value.issueTypes, type] : value.issueTypes.filter((t) => t !== type))} />{type}</label>)}</div></fieldset>
      {item.origin === "import" && <label className="space-y-1 text-sm">Stamp override<Input maxLength={100} placeholder="e.g. NEW!" value={value.stampOverride} onChange={(e) => field("stampOverride", e.target.value)} /><span className="text-xs text-muted-foreground">Clear to use the request ({item.source.stamp || "no stamp"}).</span></label>}
      <label className="space-y-1 text-sm">Family ID<Input inputMode="numeric" maxLength={50} value={value.familyId} onChange={(e) => field("familyId", e.target.value)} /></label>
      <label className="space-y-1 text-sm">Configurable<select className={selectClass} value={value.configurable} onChange={(e) => field("configurable", e.target.value as BuildDetails["configurable"])}><option value="UNKNOWN">Not checked</option><option value="YES">Yes · Kit Details / FSKUs</option><option value="NO">No</option></select></label>
      <label className="space-y-1 text-sm sm:col-span-2">Kit Details FSKUs<Input placeholder="F1301, F2209" maxLength={2000} value={value.fskus} onChange={(e) => field("fskus", e.target.value)} /></label>
      <label className="space-y-1 text-sm">Default category ID<Input inputMode="numeric" maxLength={50} value={value.defaultCategory} onChange={(e) => field("defaultCategory", e.target.value)} /></label>
      <label className="space-y-1 text-sm">Category list<Input placeholder="Include the default category" maxLength={2000} value={value.categoryList} onChange={(e) => field("categoryList", e.target.value)} /></label>
      {categoryWarning(value) && <p role="status" className="text-sm text-amber-800 dark:text-amber-300 sm:col-span-2">{categoryWarning(value)}</p>}
      <p className="text-xs text-muted-foreground sm:col-span-2">Sort order is checked off after placement in each relevant category: LTO first, then New, then standard groupings.</p>
      <label className="space-y-1 text-sm">Long-description approach<select className={selectClass} value={value.descriptionMode} onChange={(e) => field("descriptionMode", e.target.value as BuildDetails["descriptionMode"])}>{Object.entries(DESCRIPTION_MODES).map(([mode, label]) => <option key={mode} value={mode}>{mode === "REQUEST" ? `${label} (${item.source.isPdpRequested ? DESCRIPTION_MODES.PDP : DESCRIPTION_MODES.TEXT})` : label}</option>)}</select></label>
      <label className="space-y-1 text-sm">Designed PDP user story<Input placeholder={item.source.pdpStory || "Separate PDP task number or link"} maxLength={500} value={value.pdpStory} onChange={(e) => field("pdpStory", e.target.value)} /></label>
      <label className="space-y-1 text-sm sm:col-span-2">PDP design link<Input type="url" placeholder="https://xd.adobe.com/view/…" maxLength={2000} value={value.pdpDesignUrl} onChange={(e) => field("pdpDesignUrl", e.target.value)} /></label>
      {value.descriptionMode === "US_PDP_CA_TLD" && <p className="text-xs text-muted-foreground sm:col-span-2">Use the design for the US PDP. Track text long descriptions separately for Canadian English and Canadian French.</p>}
      <label className="space-y-1 text-sm sm:col-span-2">Translation request / Smartling job<Input maxLength={500} value={value.translationJob} onChange={(e) => field("translationJob", e.target.value)} /></label>
      <label className="space-y-1 text-sm">Translation submission date<Input type="date" value={value.translationSubmitted} onChange={(e) => field("translationSubmitted", e.target.value)} /></label>
      <label className="space-y-1 text-sm">Translation deadline<Input type="date" value={value.translationDeadline} onChange={(e) => field("translationDeadline", e.target.value)} /></label>
      <label className="space-y-1 text-sm">Translation received date<Input type="date" value={value.translationReceived} onChange={(e) => field("translationReceived", e.target.value)} /></label>
      <label className="space-y-1 text-sm">URL / Sitecore item path<Input placeholder="/productstore/category/product-slug" maxLength={2000} value={value.urlPath} onChange={(e) => field("urlPath", e.target.value)} /></label>
    </fieldset>
    <p className="text-xs text-muted-foreground">Receiving translations does not check off CMS language entry. Savings follow the source request. Checkoffs confirm CMS entry.</p>
  </section>;
}
