"use client";

import Image from "next/image";
import { forwardRef, useState, useEffect, useRef, useCallback, useImperativeHandle } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card } from "../ui/card";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import RichTextEditor from "../ui/rich-text-editor";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "../ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { useForm, SubmitHandler, SubmitErrorHandler, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  OFF_SALE_MESSAGE_VALUES,
  OpenStockSKUFormSchema,
  OpenStockSKUFormData,
  STAMP_VALUES,
  type OffSaleMessage,
  type Stamp,
} from "./OpenStockTypes";
import { toTitleCase } from "@/lib/textUtils";
import { DatePicker } from "@/components/ui/datepicker";
import { COMMON_ACCESSORY_PRESETS } from "@/lib/openStock/accessoryPresets";
import {
  decodeProductFacetSelections,
  encodeProductFacetSelections,
  PRODUCT_CATEGORY_GROUPS,
  PRODUCT_FACET_GROUPS,
  type ProductFacetLabel,
  type ProductFacetSelections,
} from "@/lib/openStock/categoryFacets";
import { UNIT_OF_MEASURE_TITLES, countries } from "@/lib/openStock/constants";
import { AlertCircle, AlertTriangle, Check, ChevronDown, Copy, Download, Loader2, Plus, Search, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import QaPanel from "./QaPanel";
import LiveImportPanel from "./LiveImportPanel";
import { buildQaContext } from "@/lib/qa/context";
import { runQaChecks } from "@/lib/qa/engine";
import type {
  QaResult,
  QaSkuSetupResult,
  QaSpellCheckResponse,
  QaSpellField,
} from "@/lib/qa/types";
import type { ImportPayload } from "@/lib/openStock/excelTemplate";
import type { WordSkuImport } from "@/lib/openStock/wordImport";
import {
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  endOfMonth,
  format,
  isBefore,
  startOfDay,
} from "date-fns";
import { getUpdateApprovalWarning } from "@/lib/workRequestUpdatePolicy";

/* ── Date string helpers ─────────────────────────────────────────────────────
   Dates are stored as "YYYY-MM-DD". Parse/format in local time — new Date("YYYY-MM-DD")
   parses as UTC midnight, which displays as the previous day in US timezones. */
function parseDateString(value?: string): Date | undefined {
  if (!value) return undefined;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
}

function toDateString(date?: Date): string {
  if (!date) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/* In full-page view the preview pane follows the section being scrolled.
   Each section maps to a representative field in the preview highlight map;
   null means "clear the highlight" (nothing in the preview corresponds). */
const SECTION_PREVIEW_FIELD: (string | null)[] = [
  null, // Markets
  "productName", // Product
  "shortDescriptionenUS", // Descriptions
  "__pricingSection", // Savings & Availability → price block (pseudo-field, see PreviewPane)
  "recommendedProducts", // Related → carousel
  null, // Categories & Facets — no preview element
  null, // Images — network paths have no preview element
  null, // Finalize — future QA checks
];

// The app scrolls inside a nested overflow container (see app/layout.tsx),
// not the window — find the element that actually scrolls.
function getScrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY)) return node;
    node = node.parentElement;
  }
  return null;
}

const END_DATE_PRESETS: { label: string; compute: (start: Date) => Date }[] = [
  { label: "+1 week", compute: (start) => addWeeks(start, 1) },
  { label: "+2 weeks", compute: (start) => addWeeks(start, 2) },
  { label: "+1 month", compute: (start) => addMonths(start, 1) },
  { label: "End of month", compute: (start) => endOfMonth(start) },
];

const COPY_MARKET_DETAILS_HELP =
  "Copies Unit of Measure, Savings Amount, sale dates, and No end date to the other selected markets.";

const MARKET_DISPLAY_ORDER = ["enUS", "enCA", "esMX"] as const;

function sortMarketCultures<T extends string>(values: T[]) {
  return [...values].sort((a, b) => {
    const aIndex = MARKET_DISPLAY_ORDER.indexOf(a as (typeof MARKET_DISPLAY_ORDER)[number]);
    const bIndex = MARKET_DISPLAY_ORDER.indexOf(b as (typeof MARKET_DISPLAY_ORDER)[number]);
    const normalizedA = aIndex === -1 ? Number.MAX_SAFE_INTEGER : aIndex;
    const normalizedB = bIndex === -1 ? Number.MAX_SAFE_INTEGER : bIndex;
    return normalizedA === normalizedB ? a.localeCompare(b) : normalizedA - normalizedB;
  });
}

/* ── Wizard steps ────────────────────────────────────────────────────────── */
const MARKET_LONG_DESCRIPTION_FIELDS = {
  enCA: "longDescriptionenCA",
  esMX: "longDescriptionesMX",
} as const;

type MarketLongDescriptionCulture = keyof typeof MARKET_LONG_DESCRIPTION_FIELDS;

function isMarketLongDescriptionCulture(
  culture: string
): culture is MarketLongDescriptionCulture {
  return culture in MARKET_LONG_DESCRIPTION_FIELDS;
}

const STEPS: {
  label: string;
  subtitle: string;
  hint: string;
  validateFields: (keyof OpenStockSKUFormData)[];
}[] = [
  {
    label: "Markets",
    subtitle: "Where will this product be sold?",
    hint: "Select all countries where this SKU will be available. You'll set displayed savings amounts and availability dates in the Savings & Availability step.",
    validateFields: ["cultures"],
  },
  {
    label: "Product",
    subtitle: "Basic product identification.",
    hint: "The SKU number links this record to the product catalog. The product name appears as the headline on the product page. A stamp adds a small label next to the product name; Off Sale Messaging is shown when the product runs out of stock.",
    validateFields: ["skuNumber", "productName"],
  },
  {
    label: "Descriptions",
    subtitle: "Copy that appears on the product page.",
    hint: "The short description is shown near the top of the product page. The Text Long Description supports rich formatting — use bullet lists, bold, and italics to highlight key features.",
    validateFields: ["shortDescriptionenUS", "longDescription"],
  },
  {
    label: "Savings & Availability",
    subtitle: "Market-specific savings and sale dates.",
    hint: "Unit of Measure and On Sale Start are needed before the SKU is complete. Savings Amount is the discount amount shown on the product page; leave it blank when no savings should display.",
    validateFields: [
      "onSaleDateenUS",
      "offSaleDateenUS",
      "onSaleDateenCA",
      "offSaleDateenCA",
      "onSaleDateesMX",
      "offSaleDateesMX",
    ],
  },
  {
    label: "Related",
    subtitle: "Products shown alongside this SKU.",
    hint: "Recommended products appear in a carousel below the main product. Accessories appear in a separate panel. Type or paste SKU numbers and press Add or Enter to confirm.",
    validateFields: [],
  },
  {
    label: "Categories & Facets",
    subtitle: "Optional category and filtering suggestions.",
    hint: "Use this when you know where the product should appear in navigation or which product filters should apply. Leave it blank if you are unsure.",
    validateFields: [],
  },
  {
    label: "Images",
    subtitle: "Photography and packaging sources for designers.",
    hint: "A map for the design team: where to pull product photography and label files from, and how to set them up for web. Paste full network paths. Fill out the Canada fields only when they differ from the US.",
    validateFields: [],
  },
  {
    label: "Finalize",
    subtitle: "Final review before saving.",
    hint: "",
    validateFields: [],
  },
];

/* ── Small helpers ───────────────────────────────────────────────────────── */
const SHORT_DESCRIPTION_SOFT_LIMIT = 180;
const RECOMMENDED_PRODUCTS_TARGET = 12;
const RECOMMENDED_PRODUCTS_SOFT_MAX = 20;
const ACCESSORIES_SOFT_MAX = 3;

function FieldLabel({
  children,
  optional,
  required,
  completionRequired,
  htmlFor,
}: {
  children: React.ReactNode;
  optional?: boolean;
  required?: boolean;
  completionRequired?: boolean;
  htmlFor?: string;
}) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium mb-1.5">
      {children}
      {required && <span className="ml-1 text-destructive">*</span>}
      {optional && (
        <span className="ml-1.5 text-xs font-normal text-muted-foreground">(optional)</span>
      )}
      {completionRequired && (
        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
          (required to complete)
        </span>
      )}
    </label>
  );
}

function SoftLimitCounter({
  count,
  limit,
  unit,
}: {
  count: number;
  limit: number;
  unit: string;
}) {
  const overLimit = count > limit;

  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-medium",
        overLimit
          ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
          : "bg-muted text-muted-foreground"
      )}
    >
      {count}/{limit} {unit}
    </span>
  );
}

function RecommendedProductsCounter({ count }: { count: number }) {
  const statusClass =
    count < RECOMMENDED_PRODUCTS_TARGET || count > RECOMMENDED_PRODUCTS_SOFT_MAX
      ? "bg-destructive/10 text-destructive"
      : count === RECOMMENDED_PRODUCTS_TARGET
        ? "bg-primaryCol/10 text-primaryCol"
        : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300";

  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", statusClass)}>
      {count}/{RECOMMENDED_PRODUCTS_TARGET} SKUs
    </span>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-destructive">{message}</p>;
}

function StepHint({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-5 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground leading-relaxed">
      {children}
    </div>
  );
}

/* ── Chip input for SKU lists ────────────────────────────────────────────── */
function FormSectionHeader({ step }: { step: number }) {
  const section = STEPS[step];

  return (
    <div className="mb-4">
      <div className="border-b pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primaryCol text-xs font-bold text-white">
            {step + 1}
          </span>
          <h2 className="text-base font-semibold">{section.label}</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{section.subtitle}</p>
      </div>
      {section.hint && <StepHint>{section.hint}</StepHint>}
    </div>
  );
}

function SkuChipInput({
  value,
  onChange,
  placeholder,
  id,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  id?: string;
}) {
  const [input, setInput] = useState("");

  function addSkus(raw: string) {
    const skus = raw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    if (!skus.length) return;
    onChange([...new Set([...value, ...skus])]);
    setInput("");
  }

  return (
    <div>
      <div className="flex gap-2">
        <Input
          id={id}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); addSkus(input); }
          }}
          placeholder={placeholder ?? "e.g. 119, 6601…"}
          className="text-sm"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => addSkus(input)}
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Add
        </Button>
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {value.map((sku) => (
            <span
              key={sku}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
            >
              {sku}
              <button
                type="button"
                aria-label={`Remove ${sku}`}
                onClick={() => onChange(value.filter((s) => s !== sku))}
                className="-my-1 rounded-full p-1 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Per-market detail block ─────────────────────────────────────────────── */
function MultiSelectCheckboxGroup({
  values,
  onChange,
  options,
  columns = 2,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  options: readonly string[];
  columns?: 1 | 2;
}) {
  function toggle(option: string, checked: boolean) {
    onChange(
      checked
        ? [...values, option]
        : values.filter((value) => value !== option)
    );
  }

  return (
    <div className={cn("grid gap-2", columns === 2 ? "sm:grid-cols-2" : "grid-cols-1")}>
      {options.map((option) => {
        const checked = values.includes(option);
        return (
          <label
            key={option}
            className={cn(
              "flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors",
              checked
                ? "border-primaryCol bg-primaryCol/10 text-foreground"
                : "border-border bg-background hover:bg-muted"
            )}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => toggle(option, event.target.checked)}
              className="h-4 w-4 rounded border-border accent-primaryCol"
            />
            <span>{option}</span>
          </label>
        );
      })}
    </div>
  );
}

function ProductFacetSelector({
  selections,
  onChange,
}: {
  selections: ProductFacetSelections;
  onChange: (next: ProductFacetSelections) => void;
}) {
  const [facetToAdd, setFacetToAdd] = useState("");
  const activeFacets = PRODUCT_FACET_GROUPS.filter(
    (group) => Object.prototype.hasOwnProperty.call(selections, group.label)
  );
  const inactiveFacets = PRODUCT_FACET_GROUPS.filter(
    (group) => !activeFacets.some((active) => active.label === group.label)
  );

  function updateFacet(label: ProductFacetLabel, refiners: string[]) {
    const next: ProductFacetSelections = { ...selections };
    if (refiners.length === 0) delete next[label];
    else next[label] = refiners;
    onChange(next);
  }

  function addFacet(label: string) {
    const facet = PRODUCT_FACET_GROUPS.find((group) => group.label === label);
    if (!facet) return;
    onChange({ ...selections, [facet.label]: selections[facet.label] ?? [] });
    setFacetToAdd("");
  }

  function removeFacet(label: ProductFacetLabel) {
    const next: ProductFacetSelections = { ...selections };
    delete next[label];
    onChange(next);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select value={facetToAdd} onValueChange={addFacet}>
          <SelectTrigger className="w-full sm:w-72">
            <SelectValue placeholder="Add a product facet..." />
          </SelectTrigger>
          <SelectContent>
            {inactiveFacets.map((group) => (
              <SelectItem key={group.label} value={group.label}>
                {group.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Add only the facets that apply to this SKU.
        </p>
      </div>

      {activeFacets.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
          No product facets selected.
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {activeFacets.map((group) => (
            <div key={group.label} className="rounded-lg border bg-background p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold">{group.label}</h4>
                  <p className="text-xs text-muted-foreground">
                    {(selections[group.label] ?? []).length} selected
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 text-muted-foreground hover:text-destructive"
                  onClick={() => removeFacet(group.label)}
                >
                  <X className="h-3.5 w-3.5" />
                  Remove
                </Button>
              </div>
              <MultiSelectCheckboxGroup
                values={selections[group.label] ?? []}
                onChange={(next) => updateFacet(group.label, next)}
                options={group.refiners}
                columns={group.label === "Flavor" ? 2 : 1}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CategorySuggestionGroup({
  values,
  onChange,
}: {
  values: string[];
  onChange: (next: string[]) => void;
}) {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    () => new Set()
  );

  function toggle(option: string, checked: boolean) {
    onChange(
      checked
        ? Array.from(new Set([...values, option]))
        : values.filter((value) => value !== option)
    );
  }

  function toggleExpanded(category: string) {
    setExpandedCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {PRODUCT_CATEGORY_GROUPS.map((group) => {
        const parentChecked = values.includes(group.label);
        const hasSubcategories = group.subcategories.length > 0;
        const expanded = expandedCategories.has(group.label);
        const selectedSubcategories = group.subcategories.filter((subcategory) =>
          values.includes(`${group.label} > ${subcategory}`)
        );
        const selectedCount =
          (parentChecked ? 1 : 0) + selectedSubcategories.length;

        return (
          <div
            key={group.label}
            className={cn(
              "rounded-lg border bg-background p-3 transition-colors",
              selectedCount > 0 && "border-primaryCol/60 bg-primaryCol/[0.03]"
            )}
          >
            <div className="flex items-center gap-2">
              <label
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors",
                  parentChecked
                    ? "bg-primaryCol/10 text-foreground"
                    : "hover:bg-muted"
                )}
              >
                <input
                  type="checkbox"
                  checked={parentChecked}
                  onChange={(event) => toggle(group.label, event.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primaryCol"
                />
                <span className="truncate">{group.label}</span>
                {selectedCount > 0 && (
                  <span className="ml-auto shrink-0 rounded-full bg-primaryCol/10 px-2 py-0.5 text-[11px] font-medium text-primaryCol">
                    {selectedCount} selected
                  </span>
                )}
              </label>

              {hasSubcategories && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-expanded={expanded}
                  aria-label={`${expanded ? "Collapse" : "Expand"} ${group.label} subcategories`}
                  className="h-8 w-8 shrink-0"
                  onClick={() => toggleExpanded(group.label)}
                >
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform",
                      expanded && "rotate-180"
                    )}
                  />
                </Button>
              )}
            </div>

            {hasSubcategories && !expanded && selectedSubcategories.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1 pl-8">
                {selectedSubcategories.map((subcategory) => (
                  <span
                    key={subcategory}
                    className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                  >
                    {subcategory}
                  </span>
                ))}
              </div>
            )}

            {hasSubcategories && expanded && (
              <div className="mt-2 border-l pl-3">
                <div className="grid gap-1.5">
                  {group.subcategories.map((subcategory) => {
                    const option = `${group.label} > ${subcategory}`;
                    const checked = values.includes(option);
                    return (
                      <label
                        key={option}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                          checked
                            ? "bg-primaryCol/10 text-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => toggle(option, event.target.checked)}
                          className="h-4 w-4 rounded border-border accent-primaryCol"
                        />
                        <span>{subcategory}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MarketDetailBlock({
  culture,
  workRequestGoLiveDate,
  control,
  register,
  watch,
  setValue,
  errors,
  ongoing,
  onOngoingChange,
  onCopyToOthers,
}: {
  culture: string;
  workRequestGoLiveDate?: string | null;
  control: ReturnType<typeof useForm<OpenStockSKUFormData>>["control"];
  register: ReturnType<typeof useForm<OpenStockSKUFormData>>["register"];
  watch: ReturnType<typeof useForm<OpenStockSKUFormData>>["watch"];
  setValue: ReturnType<typeof useForm<OpenStockSKUFormData>>["setValue"];
  errors: ReturnType<typeof useForm<OpenStockSKUFormData>>["formState"]["errors"];
  ongoing: boolean;
  onOngoingChange: (ongoing: boolean) => void;
  onCopyToOthers?: () => void;
}) {
  const country = countries.find((c) => c.cultureCode === culture);
  const uomValueField = `unitOfMeasureValue${culture}` as keyof OpenStockSKUFormData;
  const uomTitleField = `unitOfMeasureTitle${culture}` as keyof OpenStockSKUFormData;
  const savingsField = `savingsAmount${culture}` as keyof OpenStockSKUFormData;
  const onSaleField = `onSaleDate${culture}` as keyof OpenStockSKUFormData;
  const offSaleField = `offSaleDate${culture}` as keyof OpenStockSKUFormData;

  const uomValue = watch(uomValueField) as string | undefined;
  const uomTitle = watch(uomTitleField) as string | undefined;
  const uomPreview = [uomValue, uomTitle].filter(Boolean).join(" ");
  const currencyCode = country?.currency ?? "";
  const usSavingsRaw = (watch("savingsAmountenUS") as string | undefined) ?? "";
  const caSavingsRaw = (watch("savingsAmountenCA") as string | undefined) ?? "";
  const [customUom, setCustomUom] = useState(false);
  // Derived so a custom title arriving from outside this block (e.g.
  // "Copy to other markets") also shows the custom-unit input.
  const showCustomUom =
    customUom || Boolean(uomTitle && !UNIT_OF_MEASURE_TITLES.includes(uomTitle));

  const onSaleValue = watch(onSaleField) as string | undefined;
  const offSaleValue = watch(offSaleField) as string | undefined;
  const onSaleDate = parseDateString(onSaleValue);
  const offSaleDate = parseDateString(offSaleValue);
  const presetStartDate = parseDateString(workRequestGoLiveDate ?? undefined);
  const startsInPast = Boolean(onSaleDate && isBefore(onSaleDate, startOfDay(new Date())));
  const isCanada = culture === "enCA";
  const caUsesFluidOunces =
    isCanada && (uomTitle ?? "").trim().toLowerCase().replace(/\./g, "") === "fl oz";
  const usSavings = Number(usSavingsRaw);
  const caSavings = Number(caSavingsRaw);
  const usHasSavings =
    usSavingsRaw.trim() !== "" && Number.isFinite(usSavings) && usSavings > 0;
  const caSavingsNeedsReview =
    isCanada &&
    usHasSavings &&
    (!caSavingsRaw.trim() ||
      (Number.isFinite(caSavings) && caSavings === usSavings));

  function applyLimitedTimePreset() {
    if (!presetStartDate) return;
    onOngoingChange(false);
    setValue(onSaleField, toDateString(presetStartDate), {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue(offSaleField, toDateString(endOfMonth(presetStartDate)), {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  function applyOngoingPreset() {
    if (!presetStartDate) return;
    onOngoingChange(true);
    setValue(onSaleField, toDateString(presetStartDate), {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue(offSaleField, "", {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  let saleSummary: string | null = null;
  if (onSaleDate && ongoing) {
    saleSummary = `On sale from ${format(onSaleDate, "MMM d, yyyy")}, no end date`;
  } else if (onSaleDate && offSaleDate && !isBefore(offSaleDate, onSaleDate)) {
    const days = differenceInCalendarDays(offSaleDate, onSaleDate) + 1;
    saleSummary = `On sale ${format(onSaleDate, "MMM d")} – ${format(
      offSaleDate,
      "MMM d, yyyy"
    )} · ${days} day${days === 1 ? "" : "s"}`;
  }

  return (
    <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {country?.imgSrc && (
            <Image
              src={country.imgSrc}
              alt={country.name ?? culture}
              width={24}
              height={24}
              className="rounded-sm"
            />
          )}
          <span className="font-semibold text-sm">{country?.name ?? culture}</span>
          <span className="text-xs text-muted-foreground">{currencyCode}</span>
        </div>
        {onCopyToOthers && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 text-xs"
            onClick={onCopyToOthers}
            title={COPY_MARKET_DETAILS_HELP}
            aria-label={COPY_MARKET_DETAILS_HELP}
          >
            <Copy className="h-3 w-3 mr-1" />
            Copy UOM, savings & dates
          </Button>
        )}
      </div>

      {/* Unit of measure */}
      <div>
        <FieldLabel completionRequired htmlFor={uomValueField}>Unit of Measure</FieldLabel>
        <p className="text-xs text-muted-foreground mb-2">
          Enter the size shown on the product page. Examples are placeholders only - they are not saved until typed or selected. For example,{" "}
          <span className="font-medium">8 fl oz</span> or{" "}
          <span className="font-medium">2 products</span>.
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <Input
            id={uomValueField}
            className="w-20 text-sm"
            placeholder="Value"
            {...register(uomValueField)}
          />
          <div data-field={uomTitleField}>
            <Controller
              control={control}
              name={uomTitleField}
              defaultValue=""
              render={({ field }) => (
                <Select
                  value={showCustomUom ? "__custom" : ((field.value ?? "") as string)}
                  onValueChange={(value) => {
                    if (value === "__custom") {
                      setCustomUom(true);
                      field.onChange("");
                      return;
                    }
                    setCustomUom(false);
                    field.onChange(value);
                  }}
                >
                  <SelectTrigger className="w-32 text-sm">
                    <SelectValue placeholder="Select unit" />
                  </SelectTrigger>
                  <SelectContent>
                    {UNIT_OF_MEASURE_TITLES.map((u) => (
                      <SelectItem key={u} value={u}>{u}</SelectItem>
                    ))}
                    <SelectItem value="__custom">Custom...</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          {showCustomUom && (
            <Input
              className="w-36 text-sm"
              placeholder="Enter custom unit"
              {...register(uomTitleField)}
            />
          )}
          {uomPreview && (
            <span className="text-xs text-muted-foreground bg-background border rounded px-2 py-1">
              Shows as:{" "}
              <span className="font-medium text-foreground">{uomPreview}</span>
            </span>
          )}
        </div>
        {caUsesFluidOunces && (
          <p className="mt-2 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-500">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Canada unit of measure should usually be metric, not fl oz.
          </p>
        )}
      </div>

      {/* Savings */}
      <div>
        <FieldLabel optional htmlFor={savingsField}>Savings Amount</FieldLabel>
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-muted-foreground">$</span>
          <Input
            id={savingsField}
            type="number"
            step="0.01"
            min="0"
            className="w-28 text-sm"
            placeholder="0.00"
            {...register(savingsField)}
          />
          <span className="text-xs text-muted-foreground">{currencyCode}</span>
        </div>
        {caSavingsNeedsReview && (
          <p className="mt-2 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-500">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Check Canada savings. If the US has savings, CA usually needs its own amount.
          </p>
        )}
      </div>

      {/* Sale dates */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <FieldLabel>Sale Dates</FieldLabel>
          <div className="flex items-center gap-3">
            {(onSaleValue || offSaleValue) && (
              <button
                type="button"
                className="text-xs underline-offset-2 hover:underline"
                onClick={() => {
                  setValue(onSaleField, "", { shouldDirty: true, shouldValidate: true });
                  setValue(offSaleField, "", { shouldDirty: true, shouldValidate: true });
                }}
              >
                Clear dates
              </button>
            )}
            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
              <Switch
                checked={ongoing}
                onCheckedChange={(checked) => {
                  onOngoingChange(checked);
                  if (checked) {
                    setValue(offSaleField, "", { shouldValidate: true });
                  }
                }}
              />
              No end date
            </label>
          </div>
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Quick presets:</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-2 text-xs font-normal"
            disabled={!presetStartDate}
            title={
              presetStartDate
                ? "Use the Work Request go-live date through the end of that month"
                : "Set a Work Request go-live date to use this preset"
            }
            onClick={applyLimitedTimePreset}
          >
            LTO
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-2 text-xs font-normal"
            disabled={!presetStartDate}
            title={
              presetStartDate
                ? "Use the Work Request go-live date and no end date"
                : "Set a Work Request go-live date to use this preset"
            }
            onClick={applyOngoingPreset}
          >
            Ongoing
          </Button>
          {presetStartDate && (
            <span className="text-xs text-muted-foreground">
              Uses {format(presetStartDate, "MMM d, yyyy")}
            </span>
          )}
        </div>
        <div className={cn("grid gap-3", ongoing ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-1">
              On sale start
              <span className="ml-1 font-normal">(required to complete)</span>
            </p>
            <Controller
              control={control}
              name={onSaleField}
              render={({ field }) => (
                <DatePicker
                  date={parseDateString(field.value as string | undefined)}
                  setDate={(d) => field.onChange(toDateString(d))}
                />
              )}
            />
          </div>
          {!ongoing && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">On sale end</p>
              <Controller
                control={control}
                name={offSaleField}
                render={({ field }) => (
                  <DatePicker
                    date={parseDateString(field.value as string | undefined)}
                    setDate={(d) => field.onChange(toDateString(d))}
                    disabled={onSaleDate ? { before: onSaleDate } : undefined}
                  />
                )}
              />
            </div>
          )}
        </div>
        {!ongoing && onSaleDate && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Set end date:</span>
            {END_DATE_PRESETS.map((preset) => (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-2 text-xs font-normal"
                onClick={() =>
                  setValue(offSaleField, toDateString(preset.compute(onSaleDate)), {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                {preset.label}
              </Button>
            ))}
          </div>
        )}
        <FieldError message={errors[offSaleField]?.message as string | undefined} />
        {saleSummary && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded border bg-background px-2 py-1 text-xs">
            <Check className="h-3 w-3 shrink-0 text-primaryCol" />
            <span className="font-medium">{saleSummary}</span>
          </p>
        )}
        {startsInPast && (
          <p className="mt-1.5 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-500">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            The start date is in the past.
          </p>
        )}
      </div>
    </div>
  );
}

/* ── Main form ───────────────────────────────────────────────────────────── */
type OpenStockFormParams = {
  workRequestId: number;
  workRequestGoLiveDate?: string | null;
  updateApprovalWarningDays?: number;
  lateUpdateWarningAcknowledged?: boolean;
  initialImport?: ImportPayload | null;
  initialImportIsDirty?: boolean;
  editingOpenStockId?: number | null;
  editingStatus?: string | null;
  onPreviewChange?: (
    data: OpenStockSKUFormData,
    extras: { recommendedProducts: string[]; accessories: string[] }
  ) => void;
  onFieldFocus?: (field: string | null) => void;
  onDirtyChange?: (dirty: boolean) => void;
};

export type OpenStockSKUFormHandle = {
  saveDraft: () => Promise<boolean>;
};

const OpenStockSKUForm = forwardRef<OpenStockSKUFormHandle, OpenStockFormParams>(function OpenStockSKUForm({
  workRequestId,
  workRequestGoLiveDate,
  updateApprovalWarningDays = 14,
  lateUpdateWarningAcknowledged = false,
  initialImport,
  initialImportIsDirty = true,
  editingOpenStockId,
  editingStatus,
  onPreviewChange,
  onFieldFocus,
  onDirtyChange,
}: OpenStockFormParams, ref) {
  const countryCultureMap = { US: "enUS", CA: "enCA", MX: "esMX" } as const;
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusedFieldRef = useRef<string | null>(null);
  const activeSectionFieldRef = useRef<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
    control,
    setValue,
    getValues,
    setError,
    setFocus,
    watch,
    reset,
  } = useForm<OpenStockSKUFormData>({
    resolver: zodResolver(OpenStockSKUFormSchema),
    defaultValues: {
      cultures: [],
      skuNumber: "",
      productName: "",
      stamp: undefined,
      offSaleMessage: undefined,
      shortDescriptionenUS: "",
      longDescription: "",
      longDescriptionenCA: "",
      longDescriptionesMX: "",
      isPdpRequested: false,
    },
  });

  // Set by "Save & add another" so saveSku resets instead of navigating.
  const addAnotherRef = useRef(false);

  const cultures = watch("cultures") || [];
  const displayCultures = sortMarketCultures(cultures);
  const [recommendedProducts, setRecommendedProducts] = useState<string[]>([]);
  const [accessories, setAccessories] = useState<string[]>([]);
  const [categorySuggestions, setCategorySuggestions] = useState<string[]>([]);
  const [productFacetSelections, setProductFacetSelections] = useState<ProductFacetSelections>({});
  const [categoriesFacetsExpanded, setCategoriesFacetsExpanded] = useState(false);
  const [accessoryPresetValue, setAccessoryPresetValue] = useState("");
  const [separateCAShortDescription, setSeparateCAShortDescription] = useState(false);
  const [separateMarketLongDescriptions, setSeparateMarketLongDescriptions] = useState(false);
  const [separateCAImages, setSeparateCAImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [ongoingByCulture, setOngoingByCulture] = useState<Record<string, boolean>>({});
  const [existingSkus, setExistingSkus] = useState<Set<string>>(new Set());
  const [confirmDialog, setConfirmDialog] = useState<
    | null
    | { kind: "discard" }
    | { kind: "duplicate"; data: OpenStockSKUFormData }
    | { kind: "qaErrors"; data: OpenStockSKUFormData; errorCount: number }
    | { kind: "lateUpdate"; daysUntilDue: number; dueDate: Date; resolve: (confirmed: boolean) => void }
  >(null);
  const [qaResult, setQaResult] = useState<QaResult | null>(null);
  const [qaRunning, setQaRunning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [liveImportOpenToken, setLiveImportOpenToken] = useState(0);
  const [prefilledUnsaved, setPrefilledUnsaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wordInputRef = useRef<HTMLInputElement>(null);
  const [wordImport, setWordImport] = useState<(WordSkuImport & { fileName: string }) | null>(null);
  const initialImportAppliedRef = useRef(false);

  const confirmLateUpdate = useCallback(() => {
    if (!editingOpenStockId) return Promise.resolve(true);
    if (lateUpdateWarningAcknowledged) return Promise.resolve(true);

    const warning = getUpdateApprovalWarning(
      workRequestGoLiveDate,
      updateApprovalWarningDays
    );

    if (!warning) return Promise.resolve(true);

    return new Promise<boolean>((resolve) => {
      setConfirmDialog({
        kind: "lateUpdate",
        daysUntilDue: warning.daysUntilDue,
        dueDate: warning.dueDate,
        resolve,
      });
    });
  }, [
    editingOpenStockId,
    lateUpdateWarningAcknowledged,
    updateApprovalWarningDays,
    workRequestGoLiveDate,
  ]);

  function resolveLateUpdateDialog(confirmed: boolean) {
    setConfirmDialog((current) => {
      if (current?.kind === "lateUpdate") current.resolve(confirmed);
      return null;
    });
  }

  const watchedValues = useWatch({ control });
  useEffect(() => {
    if (onPreviewChange) {
      onPreviewChange(watchedValues as OpenStockSKUFormData, { recommendedProducts, accessories });
    }
  }, [JSON.stringify(watchedValues), recommendedProducts, accessories]);

  // SKUs already on this work request, for the duplicate warning.
  useEffect(() => {
    if (!workRequestId) return;
    let cancelled = false;
    fetch(`/api/workRequest/${workRequestId}/openStock`)
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: { sku: string }[]) => {
        if (cancelled || !Array.isArray(rows)) return;
        setExistingSkus(new Set(rows.map((r) => String(r.sku).trim().toUpperCase())));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workRequestId]);

  const skuNumber = watch("skuNumber") ?? "";
  const shortDescriptionenUS = watch("shortDescriptionenUS") ?? "";
  const shortDescriptionenCA = watch("shortDescriptionenCA") ?? "";
  const isEditingExisting = Boolean(editingOpenStockId);
  const isDuplicateSku =
    !isEditingExisting && existingSkus.has(skuNumber.trim().toUpperCase());

  const hasUnsavedChanges =
    prefilledUnsaved ||
    isDirty ||
    recommendedProducts.length > 0 ||
    accessories.length > 0 ||
    categorySuggestions.length > 0 ||
    encodeProductFacetSelections(productFacetSelections).length > 0;
  const productFacetValues = encodeProductFacetSelections(productFacetSelections);
  const categoriesFacetsSelectionCount =
    categorySuggestions.length + productFacetValues.length;
  const categoriesFacetsSummary = [...categorySuggestions, ...productFacetValues];
  const visibleCategoriesFacetsSummary = categoriesFacetsSummary.slice(0, 4);
  const hiddenCategoriesFacetsSummaryCount =
    categoriesFacetsSummary.length - visibleCategoriesFacetsSummary.length;

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedChanges]);

  function handleCancel() {
    if (!hasUnsavedChanges) {
      router.push(`/workRequest/${workRequestId}`);
      return;
    }
    setConfirmDialog({ kind: "discard" });
  }

  function copyMarketDetails(sourceCulture: string) {
    const fieldPrefixes = [
      "unitOfMeasureValue",
      "unitOfMeasureTitle",
      "savingsAmount",
      "onSaleDate",
      "offSaleDate",
    ] as const;
    const targets = cultures.filter((c) => c !== sourceCulture);
    for (const target of targets) {
      for (const prefix of fieldPrefixes) {
        const value = getValues(`${prefix}${sourceCulture}` as keyof OpenStockSKUFormData) as
          | string
          | undefined;
        setValue(`${prefix}${target}` as keyof OpenStockSKUFormData, value ?? "", {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
    }
    setOngoingByCulture((prev) => {
      const sourceOngoing = prev[sourceCulture] ?? false;
      const next = { ...prev };
      targets.forEach((t) => {
        next[t] = sourceOngoing;
      });
      return next;
    });
    toast.success("Copied UOM, savings, and sale dates to the other selected markets.");
  }

  function addAccessoryPreset(sku: string) {
    setAccessoryPresetValue("");
    if (!sku) return;
    setAccessories((current) => (current.includes(sku) ? current : [...current, sku]));
  }

  const onSubmit: SubmitHandler<OpenStockSKUFormData> = async (data) => {
    if (!isEditingExisting && existingSkus.has(data.skuNumber.trim().toUpperCase())) {
      // Duplicate gate is independent of the QA gate; "Save anyway" on the
      // duplicate dialog proceeds directly to avoid stacking two dialogs.
      setConfirmDialog({ kind: "duplicate", data });
      return;
    }
    // Always re-run so the gate reflects the latest edits, not a stale result.
    const result = await runQa();
    if (result.errorCount > 0) {
      setConfirmDialog({ kind: "qaErrors", data, errorCount: result.errorCount });
      return;
    }
    await saveSku(data);
  };

  const buildUpdatePayload = useCallback((
    data: OpenStockSKUFormData,
    options: { status?: string; changeReason: string }
  ) => {
    const contentCultures =
      data.cultures?.length
        ? data.cultures
        : options.status === "DRAFT"
          ? (["enUS"] as OpenStockSKUFormData["cultures"])
          : [];
    const content = contentCultures.map((culture) => ({
      culture,
      productName: data.productName ?? "",
      shortDescription:
        (data[`shortDescription${culture}` as keyof OpenStockSKUFormData] as string | undefined) ||
        data.shortDescriptionenUS ||
        null,
      longDescription:
        (data[`longDescription${culture}` as keyof OpenStockSKUFormData] as string | undefined) ||
        data.longDescription ||
        null,
      savingsAmount: (data[`savingsAmount${culture}` as keyof OpenStockSKUFormData] as string | undefined) || "0",
      onSaleDate: (data[`onSaleDate${culture}` as keyof OpenStockSKUFormData] as string | undefined) || null,
      offSaleDate: (data[`offSaleDate${culture}` as keyof OpenStockSKUFormData] as string | undefined) || null,
      unitOfMeasureTitle: (data[`unitOfMeasureTitle${culture}` as keyof OpenStockSKUFormData] as string | undefined) || null,
      unitOfMeasureValue: (data[`unitOfMeasureValue${culture}` as keyof OpenStockSKUFormData] as string | undefined) || null,
    }));

    return {
      sku: data.skuNumber ?? "",
      notes: data.notes ?? "",
      stamp: data.stamp || null,
      offSaleMessage: data.offSaleMessage || null,
      isPdpRequested: Boolean(data.isPdpRequested),
      pdpWorkRequest: data.pdpWorkRequest ?? "",
      recommendedProducts,
      accessories,
      categorySuggestions: categorySuggestions.join("\n"),
      dietaryNeedFacets: productFacetValues.join("\n"),
      imageSkusUS: data.imageSkusUS ?? "",
      imageHeroPathUS: data.imageHeroPathUS ?? "",
      imageGlamourPathsUS: data.imageGlamourPathsUS ?? "",
      imageSkusCA: data.imageSkusCA ?? "",
      imageHeroPathCA: data.imageHeroPathCA ?? "",
      imageGlamourPathsCA: data.imageGlamourPathsCA ?? "",
      labelInfoUS: data.labelInfoUS ?? "",
      labelPackagingPathUS: data.labelPackagingPathUS ?? "",
      labelPackagingPathCA: data.labelPackagingPathCA ?? "",
      content,
      status: options.status,
      changeReason: options.changeReason,
    };
  }, [accessories, categorySuggestions, productFacetValues, recommendedProducts]);

  async function saveSku(data: OpenStockSKUFormData) {
    if (!(await confirmLateUpdate())) return;

    const addAnother = addAnotherRef.current;
    setSubmitting(true);
    setSaveState("saving");
    setSaveMessage("Saving this SKU…");
    try {
      const res = await fetch(
        editingOpenStockId
          ? `/api/workRequest/${workRequestId}/openStock/${editingOpenStockId}`
          : `/api/workRequest/${workRequestId}/openStock`,
        {
          method: editingOpenStockId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editingOpenStockId
              ? buildUpdatePayload(data, {
                  status: editingStatus === "DRAFT" ? "NEW" : undefined,
                  changeReason:
                    editingStatus === "DRAFT"
                      ? "SKU Request draft completed from SKU Request Form"
                      : "SKU Request updated from SKU Request Form",
                })
              : { data, recommendedProducts, accessories, categorySuggestions, dietaryNeedFacets: productFacetValues }
          ),
        }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || json.error || `HTTP ${res.status}`);
      }
      setSaveState("saved");
      toast.success("SKU saved.");
      if (addAnother && !editingOpenStockId) {
        setSaveMessage("SKU saved. Starting the next one…");
        // Remember the saved SKU so the duplicate guard knows about it.
        setExistingSkus((prev) =>
          new Set(prev).add(data.skuNumber.trim().toUpperCase())
        );
        resetForNextSku();
      } else {
        setSaveMessage("SKU saved. Returning to the work request…");
        router.push(`/workRequest/${workRequestId}`);
      }
    } catch (e: unknown) {
      const message = (e as Error)?.message || "Failed to save SKU.";
      setSaveState("error");
      setSaveMessage(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
      addAnotherRef.current = false;
    }
  }

  const saveDraft = useCallback(async () => {
    const data = getValues();
    if (!data.productName?.trim()) {
      setError("productName", {
        type: "required",
        message: "Product Name is required before saving a draft.",
      });
      formRef.current
        ?.querySelector<HTMLElement>('[data-fp-section="1"]')
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => setFocus("productName"), 50);
      setSaveState("error");
      setSaveMessage("Product Name is required before saving a draft.");
      toast.error("Product Name is required before saving a draft.");
      return false;
    }

    if (!(await confirmLateUpdate())) return false;

    setSubmitting(true);
    setSaveState("saving");
    setSaveMessage("Saving draft...");
    try {
      const res = await fetch(
        editingOpenStockId
          ? `/api/workRequest/${workRequestId}/openStock/${editingOpenStockId}`
          : `/api/workRequest/${workRequestId}/openStock`,
        {
          method: editingOpenStockId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editingOpenStockId
              ? buildUpdatePayload(data, {
                  status: "DRAFT",
                  changeReason: "SKU Request draft saved from SKU Request Form",
                })
              : {
                  mode: "draft",
                  data,
                  recommendedProducts,
                  accessories,
                  categorySuggestions,
                  dietaryNeedFacets: productFacetValues,
                }
          ),
        }
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || json.error || `HTTP ${res.status}`);
      }
      setSaveState("saved");
      setSaveMessage("Draft saved. Returning to the work request...");
      toast.success("SKU draft saved.");
      router.push(`/workRequest/${workRequestId}`);
      return true;
    } catch (e: unknown) {
      const message = (e as Error)?.message || "Failed to save draft.";
      setSaveState("error");
      setSaveMessage(message);
      toast.error(message);
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [accessories, buildUpdatePayload, categorySuggestions, confirmLateUpdate, editingOpenStockId, getValues, productFacetValues, recommendedProducts, router, setError, setFocus, workRequestId]);

  useImperativeHandle(ref, () => ({ saveDraft }), [saveDraft]);

  // Clear the form for the next SKU on the same work request.
  function resetForNextSku() {
    reset({
      cultures: [],
      skuNumber: "",
      productName: "",
      stamp: undefined,
      offSaleMessage: undefined,
      shortDescriptionenUS: "",
      longDescription: "",
      longDescriptionenCA: "",
      longDescriptionesMX: "",
      isPdpRequested: false,
    });
    setRecommendedProducts([]);
    setAccessories([]);
    setCategorySuggestions([]);
    setProductFacetSelections({});
    setSeparateCAShortDescription(false);
    setSeparateMarketLongDescriptions(false);
    setSeparateCAImages(false);
    setPrefilledUnsaved(false);
    setOngoingByCulture({});
    setQaResult(null);
    qaAutoRunRef.current = false;
    scrollToSection(0);
    // Let the "saved" confirmation linger briefly, then clear the bar.
    setTimeout(() => {
      setSaveState("idle");
      setSaveMessage(null);
    }, 2500);
  }

  // Scroll a section (by its data-fp-section index) into view.
  function scrollToSection(index: number) {
    const el = formRef.current?.querySelector<HTMLElement>(
      `[data-fp-section="${index}"]`
    );
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Populate the form from an imported spreadsheet payload, then re-arm QA.
  function applyImport(payload: {
    fields: OpenStockSKUFormData;
    recommendedProducts?: string[];
    accessories?: string[];
    categorySuggestions?: string[];
    dietaryNeedFacets?: string[];
  }) {
    const f = payload.fields;
    reset(f);
    setRecommendedProducts(payload.recommendedProducts ?? []);
    setAccessories(payload.accessories ?? []);
    setCategorySuggestions(payload.categorySuggestions ?? []);
    setProductFacetSelections(decodeProductFacetSelections(payload.dietaryNeedFacets ?? []));

    // Derive the UI-only toggles from the imported values.
    const usShort = (f.shortDescriptionenUS ?? "").trim();
    const caShort = (f.shortDescriptionenCA ?? "").trim();
    const defaultLong = (f.longDescription ?? "").trim();
    setSeparateCAShortDescription(Boolean(caShort) && caShort !== usShort);
    setSeparateMarketLongDescriptions(
      (Object.entries(MARKET_LONG_DESCRIPTION_FIELDS) as [
        MarketLongDescriptionCulture,
        (typeof MARKET_LONG_DESCRIPTION_FIELDS)[MarketLongDescriptionCulture],
      ][]).some(([culture, field]) => {
        if (!(f.cultures ?? []).includes(culture)) return false;
        const marketLong = ((f[field] as string | undefined) ?? "").trim();
        return Boolean(marketLong) && marketLong !== defaultLong;
      })
    );
    setSeparateCAImages(
      Boolean(
        (f.imageSkusCA ?? "").trim() ||
          (f.imageHeroPathCA ?? "").trim() ||
          (f.imageGlamourPathsCA ?? "").trim()
      )
    );
    const ongoing: Record<string, boolean> = {};
    for (const culture of f.cultures ?? []) {
      const on = (f[`onSaleDate${culture}` as keyof OpenStockSKUFormData] as string | undefined)?.trim();
      const off = (f[`offSaleDate${culture}` as keyof OpenStockSKUFormData] as string | undefined)?.trim();
      if (on && !off) ongoing[culture] = true;
    }
    setOngoingByCulture(ongoing);

    setQaResult(null);
    setPrefilledUnsaved(initialImportIsDirty);
    qaAutoRunRef.current = false;
    scrollToSection(0);
  }

  useEffect(() => {
    if (!initialImport || initialImportAppliedRef.current) return;
    initialImportAppliedRef.current = true;
    applyImport(initialImport);
    // The initial import should hydrate the duplicate/template payload once.
    // Re-running after every render would overwrite user edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialImport]);

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // let the same file be re-imported later
    if (!file) return;
    setImporting(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/openStock/import", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Import failed (HTTP ${res.status})`);
      applyImport(json);
      setWordImport(null);
      setPrefilledUnsaved(true);
      toast.success("Imported from Excel. Review the fields, then save.");
    } catch (err) {
      toast.error((err as Error)?.message || "Could not import the file.");
    } finally {
      setImporting(false);
    }
  }

  function loadWordSku(payload: ImportPayload) {
    applyImport(payload);
    setPrefilledUnsaved(true);
    toast.success("Imported from Word. Review the fields, then save.");
  }

  async function handleWordImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5_000_000) {
      toast.error("File is too large (max 5 MB).");
      return;
    }
    setImporting(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/openStock/import-word", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `Import failed (HTTP ${res.status})`);
      const result = json as WordSkuImport;
      const items = result.items.map((item) => ({
        ...item,
        fields: {
          ...item.fields,
          notes: [`Source document: ${file.name}`, item.fields.notes].filter(Boolean).join("\n"),
        },
      }));
      setWordImport({ ...result, items, fileName: file.name });
      if (items.length === 1) loadWordSku(items[0]);
      else toast.success("Choose a SKU from the Word document to load into the form.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not import the Word document.");
    } finally {
      setImporting(false);
    }
  }

  const onInvalid: SubmitErrorHandler<OpenStockSKUFormData> = (formErrors) => {
    const errorKeys = Object.keys(formErrors) as (keyof OpenStockSKUFormData)[];
    const sectionWithError = STEPS.findIndex((section) =>
      section.validateFields.some((field) => errorKeys.includes(field))
    );
    if (sectionWithError >= 0) {
      scrollToSection(sectionWithError);
      const firstErrorField = STEPS[sectionWithError].validateFields.find((field) =>
        errorKeys.includes(field)
      );
      if (firstErrorField) setTimeout(() => setFocus(firstErrorField), 50);
    }

    setSaveState("error");
    setSaveMessage("Some required fields need attention before this SKU can be saved.");
    toast.error("Some required fields need attention before saving.");
  };

  // Reports field focus to the preview, falling back to the section currently
  // scrolled into view when nothing is focused.
  function reportFieldFocus(name: string | null) {
    focusedFieldRef.current = name;
    onFieldFocus?.(name ?? activeSectionFieldRef.current);
  }

  function handleFormFocus(e: React.FocusEvent<HTMLFormElement>) {
    const target = e.target as HTMLElement;
    const name =
      target.getAttribute("name") ||
      target.closest("[data-field]")?.getAttribute("data-field");
    if (name) reportFieldFocus(name);
  }

  function handleFormBlur(e: React.FocusEvent<HTMLFormElement>) {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      reportFieldFocus(null);
    }
  }

  // Make the preview follow the section being scrolled.
  useEffect(() => {
    if (!onFieldFocus) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      const form = formRef.current;
      if (!form) return;
      const sections = form.querySelectorAll<HTMLElement>("[data-fp-section]");
      if (!sections.length) return;

      // Active section = the last one whose top has crossed a line 40% down
      // the viewport.
      const threshold = window.innerHeight * 0.4;
      let activeIndex = 0;
      sections.forEach((el) => {
        if (el.getBoundingClientRect().top <= threshold) {
          activeIndex = Number(el.dataset.fpSection) || 0;
        }
      });

      // Near the bottom there may not be enough scroll room left for the
      // final section to ever cross the threshold — treat it as active.
      const scroller = getScrollParent(form);
      if (
        scroller &&
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 8
      ) {
        activeIndex = sections.length - 1;
      }

      const field = SECTION_PREVIEW_FIELD[activeIndex] ?? null;
      if (activeSectionFieldRef.current !== field) {
        activeSectionFieldRef.current = field;
        if (!focusedFieldRef.current) onFieldFocus(field);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    // Scroll events don't bubble, and this app scrolls a nested container
    // rather than the window — capture phase catches scrolls from any element.
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      activeSectionFieldRef.current = null;
      if (!focusedFieldRef.current) onFieldFocus(null);
    };
  }, [onFieldFocus]);

  // Prevent Enter in a text input from implicitly submitting the form; saving
  // always requires an explicit click on "Save SKU".
  function handleFormKeyDown(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
      e.preventDefault();
    }
  }

  const bothUSandCA = cultures.includes("enUS") && cultures.includes("enCA");
  const marketLongDescriptionCultures = displayCultures.filter(isMarketLongDescriptionCulture);

  function clearMarketLongDescriptions() {
    for (const field of Object.values(MARKET_LONG_DESCRIPTION_FIELDS)) {
      setValue(field, "", { shouldDirty: true, shouldValidate: true });
    }
  }

  function copyDefaultLongDescriptionTo(culture: MarketLongDescriptionCulture) {
    const field = MARKET_LONG_DESCRIPTION_FIELDS[culture];
    setValue(field, getValues("longDescription") ?? "", {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  // Run all QA checks over the current form state. Returns the result so the
  // submit path can read a fresh value without waiting for a state update.
  const runQa = useCallback(async (): Promise<QaResult> => {
    setQaRunning(true);
    try {
      const data = getValues();
      const ctx = buildQaContext(data, {
        cultures: data.cultures ?? [],
        recommendedProducts,
        accessories,
        existingSkus,
        ongoingByCulture,
        separateCAShortDescription,
        separateCAImages,
        checkSpelling: (fields: QaSpellField[]): Promise<QaSpellCheckResponse> =>
          fetch("/api/qa/spellcheck", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fields }),
          })
            .then((r) => (r.ok ? r.json() : { results: {} }))
            .catch(() => ({ results: {} })),
        checkSkuSetup: (sku, cultures): Promise<QaSkuSetupResult | null> =>
          fetch("/api/qa/sku-setup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sku, cultures, workRequestId }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
      });
      const result = await runQaChecks(ctx);
      setQaResult(result);
      return result;
    } finally {
      setQaRunning(false);
    }
  }, [
    getValues,
    recommendedProducts,
    accessories,
    existingSkus,
    ongoingByCulture,
    separateCAShortDescription,
    separateCAImages,
    workRequestId,
  ]);

  // Auto-run QA once, the first time the Finalize section scrolls into view.
  const qaAutoRunRef = useRef(false);
  useEffect(() => {
    const el = formRef.current?.querySelector<HTMLElement>('[data-fp-section="7"]');
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (!qaAutoRunRef.current && entries.some((e) => e.isIntersecting)) {
          qaAutoRunRef.current = true;
          void runQa();
        }
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [runQa]);

  // Status shown in the centre of the sticky bar: save progress takes
  // precedence; otherwise a clickable summary of the latest QA result.
  function renderBarStatus() {
    const chipBase =
      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium max-w-full";
    const translucent = "bg-white/15 text-white";

    if (submitting) {
      return (
        <span className={cn(chipBase, translucent)}>
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          Saving…
        </span>
      );
    }
    if (saveState === "error") {
      return (
        <span className={cn(chipBase, "bg-white text-destructive")} title={saveMessage ?? undefined}>
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Couldn&apos;t save — try again</span>
        </span>
      );
    }
    if (saveState === "saved") {
      return (
        <span className={cn(chipBase, translucent)}>
          <Check className="h-3.5 w-3.5 shrink-0" />
          {saveMessage ?? "Saved"}
        </span>
      );
    }

    // Idle → reflect the QA result.
    const goToQa = () => scrollToSection(6);
    if (qaRunning && !qaResult) {
      return (
        <span className={cn(chipBase, translucent)}>
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          Running checks…
        </span>
      );
    }
    if (!qaResult) {
      return (
        <button type="button" onClick={goToQa} className={cn(chipBase, "bg-white/10 text-white/80 hover:bg-white/20")}>
          Run quality checks
        </button>
      );
    }
    if (qaResult.errorCount > 0) {
      const parts = [`${qaResult.errorCount} error${qaResult.errorCount === 1 ? "" : "s"}`];
      if (qaResult.warningCount) parts.push(`${qaResult.warningCount} warning${qaResult.warningCount === 1 ? "" : "s"}`);
      return (
        <button type="button" onClick={goToQa} className={cn(chipBase, "bg-white text-destructive hover:bg-white/90")}>
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {parts.join(" · ")}
        </button>
      );
    }
    if (qaResult.warningCount > 0) {
      return (
        <button type="button" onClick={goToQa} className={cn(chipBase, translucent, "hover:bg-white/25")}>
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {qaResult.warningCount} warning{qaResult.warningCount === 1 ? "" : "s"}
        </button>
      );
    }
    return (
      <button type="button" onClick={goToQa} className={cn(chipBase, translucent, "hover:bg-white/25")}>
        <Check className="h-3.5 w-3.5 shrink-0" />
        Checks passed
      </button>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit(onSubmit, onInvalid)}
      onFocus={handleFormFocus}
      onBlur={handleFormBlur}
      onKeyDown={handleFormKeyDown}
      className="flex min-w-0 flex-col"
    >
      {/* ── Import existing content ────────────────────────────────────────── */}
      <div className="mb-4 rounded-xl border bg-muted/30 px-4 py-3">
        <div className="flex flex-col gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Start from existing data</p>
            <p className="max-w-2xl text-xs text-muted-foreground">
              Import a Word SKU request, use a spreadsheet template, or pull content from a live SKU, then review and save.
            </p>
          </div>
          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <Button asChild variant="outline" size="sm" className="justify-center whitespace-nowrap">
              <a href="/api/openStock/template">
                <Download className="mr-1 h-3.5 w-3.5" />
                Download template
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-center whitespace-nowrap"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              {importing ? (
                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="mr-1 h-3.5 w-3.5" />
              )}
              Import from Excel
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-center whitespace-nowrap"
              disabled={importing || submitting}
              onClick={() => wordInputRef.current?.click()}
            >
              <Upload className="mr-1 h-3.5 w-3.5" />
              Import from Word
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-center whitespace-nowrap"
              onClick={() => setLiveImportOpenToken((current) => current + 1)}
            >
              <Search className="mr-1 h-3.5 w-3.5" />
              Import live SKU
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={handleImportFile}
            />
            <input
              ref={wordInputRef}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              aria-label="Import Word SKU request"
              className="hidden"
              onChange={handleWordImport}
            />
          </div>
          {wordImport && (
            <div className="space-y-2 border-t pt-3 text-sm" aria-live="polite">
              <p className="break-words font-medium">Word document: {wordImport.fileName}</p>
              {wordImport.items.length > 1 && (
                <>
                  <p className="text-xs text-muted-foreground">
                    Choose one SKU to load. Each button replaces the current form. Save each SKU before loading the next, or import this document again from a new SKU request.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {wordImport.items.map((item) => (
                      <Button
                        key={item.fields.skuNumber}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={submitting || importing}
                        onClick={() => loadWordSku(item)}
                      >
                        Load SKU {item.fields.skuNumber}
                      </Button>
                    ))}
                  </div>
                </>
              )}
              {wordImport.warnings.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {wordImport.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>

        <LiveImportPanel
          onImport={(payload) => {
            setWordImport(null);
            applyImport(payload);
          }}
          embedded
          hideCollapsedHeader
          openToken={liveImportOpenToken}
          className="mt-3 border-t pt-3"
        />
      </div>

      {/* ── Section content ───────────────────────────────────────────────── */}
      <div className="min-w-0 pb-2 space-y-4">
        {/* Section 0 — Markets */}
        <div data-fp-section={0} className="scroll-mt-4 rounded-xl border bg-background p-5">
          <FormSectionHeader step={0} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {countries.map((country) => {
                const cultureValue =
                  countryCultureMap[country.code as keyof typeof countryCultureMap];
                const checked = cultures.includes(cultureValue);
                return (
                  <button
                    key={country.code}
                    type="button"
                    onClick={() => {
                      const updated = checked
                        ? cultures.filter((c) => c !== cultureValue)
                        : [...cultures, cultureValue];
                      setValue("cultures", updated, { shouldValidate: true });
                    }}
                    aria-pressed={checked}
                    className={cn(
                      "relative flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-all outline-none focus-visible:ring-2 focus-visible:ring-primaryCol focus-visible:ring-offset-2",
                      checked
                        ? "border-primaryCol bg-primaryCol/10 ring-1 ring-primaryCol"
                        : "border-border bg-background hover:bg-muted"
                    )}
                  >
                    <Image
                      src={country.imgSrc}
                      alt={country.name}
                      width={40}
                      height={40}
                      className="rounded-full"
                    />
                    <div>
                      <p className="text-sm font-semibold">{country.name}</p>
                      <p className="text-xs text-muted-foreground">{country.currency}</p>
                    </div>
                    {checked && (
                      <span className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-primaryCol">
                        <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <FieldError message={errors.cultures?.message} />
          </div>

        {/* Section 1 — Product */}
        <div data-fp-section={1} className="scroll-mt-4 space-y-4 rounded-xl border bg-background p-5">
          <FormSectionHeader step={1} />
            <div>
              <FieldLabel completionRequired htmlFor="skuNumber">SKU Number</FieldLabel>
              <Input
                id="skuNumber"
                placeholder="e.g. 60113"
                aria-invalid={!!errors.skuNumber}
                {...register("skuNumber")}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Needed before the SKU is complete. Drafts can be saved while waiting for the SKU number.
              </p>
              <FieldError message={errors.skuNumber?.message} />
              {isDuplicateSku && (
                <p className="mt-1 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-500">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  This SKU is already on this work request.
                </p>
              )}
            </div>
            <div>
              <FieldLabel required htmlFor="productName">Product Name</FieldLabel>
              <Input
                id="productName"
                placeholder="e.g. Renew Intensive Skin Therapy"
                aria-invalid={!!errors.productName}
                {...register("productName")}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Required to save either a draft or a completed SKU request.
              </p>
              <FieldError message={errors.productName?.message} />
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div data-field="stamp">
                <FieldLabel optional htmlFor="stamp">Stamp</FieldLabel>
                <p className="text-xs text-muted-foreground mb-1.5">
                  Small label shown near the product title.
                </p>
                <Select
                  value={watch("stamp") ?? ""}
                  onValueChange={(v) =>
                    setValue("stamp", v as Stamp, { shouldValidate: true })
                  }
                >
                  <SelectTrigger id="stamp">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    {STAMP_VALUES.map((s) => (
                      <SelectItem key={s} value={s}>{toTitleCase(s)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div data-field="offSaleMessage">
                <FieldLabel optional htmlFor="offSaleMessage">Off Sale Messaging</FieldLabel>
                <p className="text-xs text-muted-foreground mb-1.5">
                  Message shown when stock is unavailable.
                </p>
                <Select
                  value={watch("offSaleMessage") ?? ""}
                  onValueChange={(v) =>
                    setValue("offSaleMessage", v as OffSaleMessage, { shouldValidate: true })
                  }
                >
                  <SelectTrigger id="offSaleMessage">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    {OFF_SALE_MESSAGE_VALUES.map((m) => (
                      <SelectItem key={m} value={m}>{toTitleCase(m)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

        {/* Section 2 — Descriptions */}
        <div data-fp-section={2} className="scroll-mt-4 space-y-5 rounded-xl border bg-background p-5">
          <FormSectionHeader step={2} />
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <FieldLabel completionRequired htmlFor="shortDescriptionenUS">Short Description</FieldLabel>
                  <SoftLimitCounter
                    count={shortDescriptionenUS.length}
                    limit={SHORT_DESCRIPTION_SOFT_LIMIT}
                    unit="chars"
                  />
                </div>
                {bothUSandCA && (
                  <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                    <Switch
                      checked={separateCAShortDescription}
                      onCheckedChange={(checked) => {
                        setSeparateCAShortDescription(checked);
                        if (!checked) {
                          setValue("shortDescriptionenCA", "", {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        }
                      }}
                    />
                    Different short description for Canada
                  </label>
                )}
              </div>
              {separateCAShortDescription && bothUSandCA && (
                <p className="text-xs font-medium text-muted-foreground mb-1">United States</p>
              )}
              <Textarea
                id="shortDescriptionenUS"
                className="min-h-20 text-sm"
                placeholder="e.g. Restore, replenish, and rejuvenate your skin's moisture."
                aria-invalid={!!errors.shortDescriptionenUS}
                {...register("shortDescriptionenUS")}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Needed before the SKU is complete. Drafts can be saved while copy is still pending.
              </p>
              <FieldError message={errors.shortDescriptionenUS?.message} />

              {separateCAShortDescription && bothUSandCA && (
                <div className="mt-3">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <p className="text-xs font-medium text-muted-foreground">Canada</p>
                    <SoftLimitCounter
                      count={shortDescriptionenCA.length}
                      limit={SHORT_DESCRIPTION_SOFT_LIMIT}
                      unit="chars"
                    />
                  </div>
                  <Textarea
                    id="shortDescriptionenCA"
                    className="min-h-20 text-sm"
                    placeholder="Canadian short description (if different)"
                    {...register("shortDescriptionenCA")}
                  />
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <FieldLabel completionRequired>Text Long Description</FieldLabel>
                {marketLongDescriptionCultures.length > 0 && (
                  <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                    <Switch
                      checked={separateMarketLongDescriptions}
                      onCheckedChange={(checked) => {
                        setSeparateMarketLongDescriptions(checked);
                        if (!checked) clearMarketLongDescriptions();
                      }}
                    />
                    Market-specific text long descriptions
                  </label>
                )}
              </div>
              {separateMarketLongDescriptions && marketLongDescriptionCultures.length > 0 && (
                <p className="text-xs font-medium text-muted-foreground mb-1">
                  United States / default
                </p>
              )}
              <Controller
                control={control}
                name="longDescription"
                render={({ field }) => (
                  <RichTextEditor
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    placeholder="Describe the product in detail…"
                    onFocus={() => reportFieldFocus("longDescription")}
                    onBlur={() => reportFieldFocus(null)}
                  />
                )}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Needed before the SKU is complete. Drafts can be saved while copy is still pending.
              </p>
              <FieldError message={errors.longDescription?.message} />

              {separateMarketLongDescriptions && marketLongDescriptionCultures.length > 0 && (
                <div className="mt-4 space-y-4">
                  {marketLongDescriptionCultures.map((culture) => {
                    const fieldName = MARKET_LONG_DESCRIPTION_FIELDS[culture];
                    const label =
                      countries.find((country) => country.cultureCode === culture)?.name ??
                      culture;
                    return (
                      <div key={culture}>
                        <div className="mb-1 flex items-center justify-between gap-3">
                          <p className="text-xs font-medium text-muted-foreground">
                            {label}
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1.5 px-2 text-xs"
                            onClick={() => copyDefaultLongDescriptionTo(culture)}
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy default
                          </Button>
                        </div>
                        <Controller
                          control={control}
                          name={fieldName}
                          render={({ field }) => (
                            <RichTextEditor
                              value={field.value ?? ""}
                              onChange={field.onChange}
                              placeholder={`${label} text long description (leave blank to reuse default)`}
                              onFocus={() => reportFieldFocus(fieldName)}
                              onBlur={() => reportFieldFocus(null)}
                            />
                          )}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Controller
              control={control}
              name="isPdpRequested"
              render={({ field }) => (
                <label
                  htmlFor="isPdpRequested"
                  className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border bg-muted/20 px-4 py-3"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      Detail Page Requested for this SKU?
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                      Turn this on when a Detail Page Request will be submitted separately.
                    </span>
                  </span>
                  <Switch
                    id="isPdpRequested"
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                    onBlur={field.onBlur}
                    className="mt-0.5 shrink-0"
                  />
                </label>
              )}
            />
          </div>

        {/* Section 3 — Savings & Availability (Market Details) */}
        <div data-fp-section={3} className="scroll-mt-4 rounded-xl border bg-background p-5">
          <FormSectionHeader step={3} />
            {cultures.length > 0 ? (
              <div className="flex flex-col gap-4">
                {displayCultures.map((culture) => (
                  <MarketDetailBlock
                    key={culture}
                    culture={culture}
                    workRequestGoLiveDate={workRequestGoLiveDate}
                    control={control}
                    register={register}
                    watch={watch}
                    setValue={setValue}
                    errors={errors}
                    ongoing={ongoingByCulture[culture] ?? false}
                    onOngoingChange={(checked) =>
                      setOngoingByCulture((prev) => ({ ...prev, [culture]: checked }))
                    }
                    onCopyToOthers={
                      cultures.length > 1 ? () => copyMarketDetails(culture) : undefined
                    }
                  />
                ))}
              </div>
            ) : (
              <Card className="flex flex-col items-center gap-3 p-10 text-center border-dashed">
                <p className="text-sm text-muted-foreground">No markets selected.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => scrollToSection(0)}
                >
                  Go back and select markets
                </Button>
              </Card>
            )}
          </div>

        {/* Section 4 — Related Products */}
        <div data-fp-section={4} className="scroll-mt-4 space-y-5 rounded-xl border bg-background p-5">
          <FormSectionHeader step={4} />
            <div data-field="recommendedProducts">
              <div className="flex flex-wrap items-center gap-2">
                <FieldLabel htmlFor="recommendedProducts">Recommended Products</FieldLabel>
                <RecommendedProductsCounter count={recommendedProducts.length} />
              </div>
              <p className="text-xs text-muted-foreground mb-2">
                Enter a minimum of 12 product SKU numbers.
              </p>
              <SkuChipInput
                id="recommendedProducts"
                value={recommendedProducts}
                onChange={setRecommendedProducts}
                placeholder="e.g. 119, 6601…"
              />
            </div>
            <div data-field="accessories" className="pt-4 border-t">
              <div className="flex flex-wrap items-center gap-2">
                <FieldLabel optional htmlFor="accessories">Accessories</FieldLabel>
                <SoftLimitCounter
                  count={accessories.length}
                  limit={ACCESSORIES_SOFT_MAX}
                  unit="SKUs"
                />
              </div>
              <p className="text-xs text-muted-foreground mb-2">
                Add-on products shown in the accessories panel on the PDP. Recommended soft max is 3.
              </p>
              <div className="mb-3">
                <Select
                  value={accessoryPresetValue}
                  onValueChange={addAccessoryPreset}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Add a common accessory..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-80">
                    {COMMON_ACCESSORY_PRESETS.map((preset) => (
                      <SelectItem key={preset.sku} value={preset.sku}>
                        {preset.label} ({preset.sku})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <SkuChipInput
                id="accessories"
                value={accessories}
                onChange={setAccessories}
                placeholder="e.g. 119, 6601…"
              />
            </div>
          </div>

        {/* Section 5 — Categories & Facets */}
        <div data-fp-section={5} className="scroll-mt-4 rounded-xl border bg-background p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <FormSectionHeader step={5} />
              <p className="mt-1 text-xs text-muted-foreground">
                Optional category placement and product facet suggestions.
              </p>
              {categoriesFacetsSelectionCount > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {visibleCategoriesFacetsSummary.map((value) => (
                    <span
                      key={value}
                      className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                    >
                      {value}
                    </span>
                  ))}
                  {hiddenCategoriesFacetsSummaryCount > 0 && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      +{hiddenCategoriesFacetsSummaryCount} more
                    </span>
                  )}
                </div>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5"
              aria-expanded={categoriesFacetsExpanded}
              onClick={() => setCategoriesFacetsExpanded((expanded) => !expanded)}
            >
              {categoriesFacetsExpanded ? "Collapse" : "Expand"}
              <ChevronDown
                className={cn(
                  "h-4 w-4 transition-transform",
                  categoriesFacetsExpanded && "rotate-180"
                )}
              />
            </Button>
          </div>

          {categoriesFacetsExpanded && (
            <div className="mt-5 space-y-5">
              <div data-field="categorySuggestions">
                <FieldLabel optional>Suggested Categories</FieldLabel>
                <p className="text-xs text-muted-foreground mb-3">
                  Select one or more category placements if you know where this SKU should appear.
                </p>
                <CategorySuggestionGroup
                  values={categorySuggestions}
                  onChange={setCategorySuggestions}
                />
              </div>

              <div data-field="dietaryNeedFacets" className="pt-4 border-t">
                <FieldLabel optional>Product Facets</FieldLabel>
                <p className="text-xs text-muted-foreground mb-3">
                  Add facets, then select the refiners that apply to this SKU.
                </p>
                <ProductFacetSelector
                  selections={productFacetSelections}
                  onChange={setProductFacetSelections}
                />
              </div>
            </div>
          )}
        </div>

        {/* Section 6 — Product Images */}
        <div data-fp-section={6} className="scroll-mt-4 space-y-5 rounded-xl border bg-background p-5">
          <FormSectionHeader step={6} />
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <FieldLabel optional htmlFor="imageSkusUS">Product Images</FieldLabel>
                {cultures.includes("enCA") && (
                  <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                    <Switch
                      checked={separateCAImages}
                      onCheckedChange={setSeparateCAImages}
                    />
                    Different files for Canada
                  </label>
                )}
              </div>
              <p className="text-xs text-muted-foreground mb-2">
                List all individual SKU numbers to be featured in the image, then where
                the design team should pull the photography from.
              </p>
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">SKUs featured in the image</p>
                  <Input
                    id="imageSkusUS"
                    placeholder="e.g. 60000, 60113"
                    {...register("imageSkusUS")}
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Hero image path</p>
                  <Input
                    placeholder="\\melaleuca.net\Public\DesignGroup\01 Photography\…"
                    {...register("imageHeroPathUS")}
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Glamour image paths (one per line)</p>
                  <Textarea
                    className="min-h-20 text-sm font-mono"
                    placeholder={"\\\\melaleuca.net\\Public\\DesignGroup\\…\\glamour-1.jpg\n\\\\melaleuca.net\\Public\\DesignGroup\\…\\glamour-2.jpg"}
                    {...register("imageGlamourPathsUS")}
                  />
                </div>
              </div>

              {separateCAImages && cultures.includes("enCA") && (
                <div className="mt-4 rounded-lg border bg-muted/20 p-4 space-y-3">
                  <p className="text-sm font-semibold">Canada</p>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">SKUs featured in the image</p>
                    <Input placeholder="e.g. 60000" {...register("imageSkusCA")} />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">Hero image path</p>
                    <Input
                      placeholder="\\melaleuca.net\Public\DesignGroup\01 Photography\…"
                      {...register("imageHeroPathCA")}
                    />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">Glamour image paths (one per line)</p>
                    <Textarea
                      className="min-h-20 text-sm font-mono"
                      {...register("imageGlamourPathsCA")}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t">
              <FieldLabel optional htmlFor="labelInfoUS">Labels</FieldLabel>
              <p className="text-xs text-muted-foreground mb-2">
                List the individual label to be featured and where the packaging
                artwork lives.
              </p>
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Label</p>
                  <Input
                    id="labelInfoUS"
                    placeholder="Label to be featured"
                    {...register("labelInfoUS")}
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">US packaging file path</p>
                  <Input
                    placeholder="\\melaleuca.net\Public\DesignGroup\04 Vitality for Life\…"
                    {...register("labelPackagingPathUS")}
                  />
                </div>
                {cultures.includes("enCA") && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">
                      Canada packaging file path
                      <span className="ml-1 font-normal">(only if different)</span>
                    </p>
                    <Input
                      placeholder="\\melaleuca.net\Public\DesignGroup\…"
                      {...register("labelPackagingPathCA")}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

        {/* Section 7 — Finalize (QA checks) */}
        <div data-fp-section={7} className="scroll-mt-4 space-y-5 rounded-xl border bg-background p-5">
          <FormSectionHeader step={7} />
          <div>
            <FieldLabel optional htmlFor="notes">Additional details</FieldLabel>
            <p className="text-xs text-muted-foreground mb-2">
              Anything the team should know that isn&apos;t captured above — special
              instructions, context, links, or questions.
            </p>
            <Textarea
              id="notes"
              className="min-h-24 text-sm"
              placeholder="Add any notes for the team…"
              {...register("notes")}
            />
          </div>
          <QaPanel
            result={qaResult}
            running={qaRunning}
            onRerun={() => void runQa()}
            onGoToStep={(i) => scrollToSection(i)}
          />
        </div>
      </div>

      {/* ── Sticky action bar ─────────────────────────────────────────────── */}
      <div className="sticky bottom-4 z-10 mt-4 flex items-center gap-3 rounded-xl bg-primaryCol px-4 py-3 shadow-lg sm:px-5">
        <div
          className="flex min-w-0 flex-1"
          role="status"
          aria-live="polite"
        >
          {renderBarStatus()}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            className="text-white hover:bg-white/10 hover:text-white"
            disabled={submitting}
            onClick={handleCancel}
          >
            Cancel
          </Button>

          <Button
            type="button"
            variant="ghost"
            disabled={submitting}
            className="gap-1.5 border border-white/30 text-white hover:bg-white/10 hover:text-white"
            onClick={() => void saveDraft()}
          >
            Save draft
          </Button>

          <Button
            type="button"
            variant="ghost"
            disabled={submitting}
            className="hidden gap-1.5 border border-white/30 text-white hover:bg-white/10 hover:text-white sm:inline-flex"
            onClick={() => {
              addAnotherRef.current = true;
              void handleSubmit(onSubmit, onInvalid)();
            }}
          >
            <Plus className="h-4 w-4" />
            Save &amp; add another
          </Button>

          <Button
            type="submit"
            disabled={submitting}
            className="gap-2 bg-white text-primaryCol hover:bg-white/90 font-semibold"
            onClick={() => {
              addAnotherRef.current = false;
            }}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              "Save SKU"
            )}
          </Button>
        </div>
      </div>

      {/* ── Confirmation dialogs ──────────────────────────────────────────── */}
      <AlertDialog
        open={confirmDialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            if (confirmDialog?.kind === "lateUpdate") {
              resolveLateUpdateDialog(false);
            } else {
              setConfirmDialog(null);
            }
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmDialog?.kind === "discard"
                ? "Discard unsaved changes?"
                : confirmDialog?.kind === "lateUpdate"
                ? "Update may need Program Management approval"
                : confirmDialog?.kind === "qaErrors"
                ? `${confirmDialog.errorCount} quality ${confirmDialog.errorCount === 1 ? "issue" : "issues"} found`
                : "SKU already on this request"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDialog?.kind === "discard"
                ? "This SKU has unsaved changes. If you leave now, they will be lost."
                : confirmDialog?.kind === "lateUpdate"
                ? `This request is within ${updateApprovalWarningDays} days of its go-live date (${format(confirmDialog.dueDate, "MMM d, yyyy")}). Updates this close to go live may need approval from Program Management before they can be worked.`
                : confirmDialog?.kind === "qaErrors"
                ? `This SKU has ${confirmDialog.errorCount} error-level QA ${confirmDialog.errorCount === 1 ? "finding" : "findings"}. Save anyway?`
                : confirmDialog?.kind === "duplicate"
                ? `SKU ${confirmDialog.data.skuNumber} is already on this work request. Do you want to save it again anyway?`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                if (confirmDialog?.kind === "lateUpdate") resolveLateUpdateDialog(false);
              }}
            >
              {confirmDialog?.kind === "discard"
                ? "Keep editing"
                : confirmDialog?.kind === "qaErrors"
                ? "Review issues"
                : "Cancel"}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const dialog = confirmDialog;
                if (dialog?.kind === "lateUpdate") {
                  resolveLateUpdateDialog(true);
                } else {
                  setConfirmDialog(null);
                }
                if (dialog?.kind === "discard") {
                  router.push(`/workRequest/${workRequestId}`);
                } else if (dialog?.kind === "duplicate" || dialog?.kind === "qaErrors") {
                  void saveSku(dialog.data);
                }
              }}
            >
              {confirmDialog?.kind === "discard"
                ? "Discard changes"
                : confirmDialog?.kind === "lateUpdate"
                ? "Continue with update"
                : "Save anyway"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
});

OpenStockSKUForm.displayName = "OpenStockSKUForm";

export default OpenStockSKUForm;
