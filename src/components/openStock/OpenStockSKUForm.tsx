"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Stamp, OffSaleMessage } from "@prisma/client";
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
import { useForm, SubmitHandler, SubmitErrorHandler, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { OpenStockSKUFormSchema, OpenStockSKUFormData } from "./OpenStockTypes";
import { toTitleCase } from "@/lib/textUtils";
import { DatePicker } from "@/components/ui/datepicker";
import { UNIT_OF_MEASURE_TITLES, countries } from "@/lib/openStock/constants";
import { AlertCircle, Check, ChevronLeft, ChevronRight, Loader2, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ── Wizard steps ────────────────────────────────────────────────────────── */
const STEPS: {
  label: string;
  subtitle: string;
  hint: string;
  validateFields: (keyof OpenStockSKUFormData)[];
}[] = [
  {
    label: "Markets",
    subtitle: "Where will this product be sold?",
    hint: "Select all countries where this SKU will be available. You'll set market-specific pricing and sale dates in the Pricing step.",
    validateFields: ["cultures"],
  },
  {
    label: "Product",
    subtitle: "Basic product identification.",
    hint: "The SKU number links this record to the product catalog. The product name appears as the headline on the product page.",
    validateFields: ["skuNumber", "productName"],
  },
  {
    label: "Descriptions",
    subtitle: "Copy that appears on the product page.",
    hint: "The short description is shown near the top of the product page. The Text Long Description supports rich formatting — use bullet lists, bold, and italics to highlight key features.",
    validateFields: ["shortDescriptionenUS", "longDescription"],
  },
  {
    label: "Pricing",
    subtitle: "Market-specific pricing and availability.",
    hint: "All fields are optional — leave any blank if it doesn't apply. Unit of Measure controls how the size displays on the page (e.g. '8 fl oz'). Savings Amount is the discount amount shown at checkout.",
    validateFields: [],
  },
  {
    label: "Related",
    subtitle: "Products shown alongside this SKU.",
    hint: "Recommended products appear in a carousel below the main product. Accessories appear in a separate panel. Type or paste SKU numbers and press Add or Enter to confirm.",
    validateFields: [],
  },
  {
    label: "Finalize",
    subtitle: "Review optional settings before saving.",
    hint: "A stamp adds a small label next to the product name on the page. Off Sale Messaging is displayed when this product runs out of stock.",
    validateFields: [],
  },
];

/* ── Step progress indicator ─────────────────────────────────────────────── */
function StepIndicator({ step }: { step: number }) {
  return (
    <div className="flex items-start mb-6">
      {STEPS.map((s, i) => (
        <div key={i} className="flex items-center flex-1 last:flex-none">
          <div className="flex flex-col items-center gap-1">
            <div
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all",
                i < step
                  ? "bg-primaryCol text-white"
                  : i === step
                  ? "bg-primaryCol text-white ring-2 ring-primaryCol ring-offset-2"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {i < step ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
            </div>
            <span
              className={cn(
                "text-[10px] font-medium whitespace-nowrap leading-none",
                i === step ? "text-primaryCol" : i < step ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {s.label}
            </span>
          </div>
          {i < STEPS.length - 1 && (
            <div
              className={cn(
                "h-px flex-1 mx-1 mb-4 transition-colors",
                i < step ? "bg-primaryCol" : "bg-border"
              )}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/* ── Small helpers ───────────────────────────────────────────────────────── */
function FieldLabel({ children, optional }: { children: React.ReactNode; optional?: boolean }) {
  return (
    <label className="block text-sm font-medium mb-1.5">
      {children}
      {optional && (
        <span className="ml-1.5 text-xs font-normal text-muted-foreground">(optional)</span>
      )}
    </label>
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
    <div className="mb-4 border-b pb-3">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primaryCol text-xs font-bold text-white">
          {step + 1}
        </span>
        <h2 className="text-base font-semibold">{section.label}</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{section.subtitle}</p>
    </div>
  );
}

function SkuChipInput({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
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
                onClick={() => onChange(value.filter((s) => s !== sku))}
                className="text-muted-foreground hover:text-foreground transition-colors"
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
function MarketDetailBlock({
  culture,
  control,
  register,
  watch,
  setValue,
}: {
  culture: string;
  control: ReturnType<typeof useForm<OpenStockSKUFormData>>["control"];
  register: ReturnType<typeof useForm<OpenStockSKUFormData>>["register"];
  watch: ReturnType<typeof useForm<OpenStockSKUFormData>>["watch"];
  setValue: ReturnType<typeof useForm<OpenStockSKUFormData>>["setValue"];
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
  const [customUom, setCustomUom] = useState(
    Boolean(uomTitle && !UNIT_OF_MEASURE_TITLES.includes(uomTitle))
  );
  const [ongoing, setOngoing] = useState(false);

  return (
    <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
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

      {/* Unit of measure */}
      <div>
        <FieldLabel optional>Unit of Measure</FieldLabel>
        <p className="text-xs text-muted-foreground mb-2">
          How the size displays on the page — e.g.,{" "}
          <span className="font-medium">8 fl oz</span> or{" "}
          <span className="font-medium">2 products</span>.
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <Input
            className="w-20 text-sm"
            placeholder="8"
            {...register(uomValueField)}
          />
          <div data-field={uomTitleField}>
            <Controller
              control={control}
              name={uomTitleField}
              defaultValue=""
              render={({ field }) => (
                <Select
                  value={customUom ? "__custom" : ((field.value ?? "") as string)}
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
                    <SelectValue placeholder="unit" />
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
          {customUom && (
            <Input
              className="w-36 text-sm"
              placeholder="Custom unit"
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
      </div>

      {/* Savings */}
      <div>
        <FieldLabel optional>Savings Amount</FieldLabel>
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-muted-foreground">$</span>
          <Input
            type="number"
            step="0.01"
            min="0"
            className="w-28 text-sm"
            placeholder="0.00"
            {...register(savingsField)}
          />
          <span className="text-xs text-muted-foreground">{currencyCode}</span>
        </div>
      </div>

      {/* Sale dates */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <FieldLabel optional>On Sale Start / End</FieldLabel>
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <Switch
              checked={ongoing}
              onCheckedChange={(checked) => {
                setOngoing(checked);
                if (checked) {
                  setValue(offSaleField, "", { shouldValidate: true });
                }
              }}
              className="scale-75"
            />
            Ongoing
          </label>
        </div>
        <div className={cn("grid gap-3", ongoing ? "grid-cols-1" : "grid-cols-2")}>
          <div>
            <p className="text-xs text-muted-foreground mb-1">On sale start</p>
            <Controller
              control={control}
              name={onSaleField}
              render={({ field }) => (
                <DatePicker
                  date={field.value ? new Date(field.value as string) : undefined}
                  setDate={(d) => field.onChange(d ? d.toISOString().slice(0, 10) : "")}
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
                    date={field.value ? new Date(field.value as string) : undefined}
                    setDate={(d) => field.onChange(d ? d.toISOString().slice(0, 10) : "")}
                  />
                )}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Main form ───────────────────────────────────────────────────────────── */
type OpenStockFormParams = {
  workRequestId: number;
  onPreviewChange?: (
    data: OpenStockSKUFormData,
    extras: { recommendedProducts: string[]; accessories: string[] }
  ) => void;
  onFieldFocus?: (field: string | null) => void;
};

export default function OpenStockSKUForm({
  workRequestId,
  onPreviewChange,
  onFieldFocus,
}: OpenStockFormParams) {
  const countryCultureMap = { US: "enUS", CA: "enCA", MX: "esMX" } as const;
  const [step, setStep] = useState(0);
  const [viewMode, setViewMode] = useState<"wizard" | "full">("wizard");
  const router = useRouter();

  const {
    register,
    handleSubmit,
    formState: { errors },
    control,
    setValue,
    watch,
    trigger,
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
    },
  });

  const cultures = watch("cultures") || [];
  const [recommendedProducts, setRecommendedProducts] = useState<string[]>([]);
  const [accessories, setAccessories] = useState<string[]>([]);
  const [separateCAShortDescription, setSeparateCAShortDescription] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const watchedValues = useWatch({ control });
  useEffect(() => {
    if (onPreviewChange) {
      onPreviewChange(watchedValues as OpenStockSKUFormData, { recommendedProducts, accessories });
    }
  }, [JSON.stringify(watchedValues), recommendedProducts, accessories]);

  const onSubmit: SubmitHandler<OpenStockSKUFormData> = async (data) => {
    setSubmitting(true);
    setSaveState("saving");
    setSaveMessage("Saving this SKU to the work request...");
    try {
      const res = await fetch(`/api/workRequest/${workRequestId}/openStock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data, recommendedProducts, accessories }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || `HTTP ${res.status}`);
      }
      setSaveState("saved");
      setSaveMessage("SKU saved. Returning to the work request...");
      toast.success("SKU saved.");
      router.push(`/workRequest/${workRequestId}`);
    } catch (e: unknown) {
      const message = (e as Error)?.message || "Failed to save SKU.";
      setSaveState("error");
      setSaveMessage(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const onInvalid: SubmitErrorHandler<OpenStockSKUFormData> = (formErrors) => {
    const errorKeys = Object.keys(formErrors) as (keyof OpenStockSKUFormData)[];
    const firstStepWithError = STEPS.findIndex((wizardStep) =>
      wizardStep.validateFields.some((field) => errorKeys.includes(field))
    );
    if (firstStepWithError >= 0) setStep(firstStepWithError);

    setSaveState("error");
    setSaveMessage("Some required fields need attention before this SKU can be saved.");
    toast.error("Some required fields need attention before saving.");
  };

  async function advance() {
    const fields = STEPS[step].validateFields;
    const valid = fields.length === 0 || (await trigger(fields));
    if (valid) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function handleFormFocus(e: React.FocusEvent<HTMLFormElement>) {
    const target = e.target as HTMLElement;
    const name =
      target.getAttribute("name") ||
      target.closest("[data-field]")?.getAttribute("data-field");
    if (name) onFieldFocus?.(name);
  }

  function handleFormBlur(e: React.FocusEvent<HTMLFormElement>) {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      onFieldFocus?.(null);
    }
  }

  const bothUSandCA = cultures.includes("enUS") && cultures.includes("enCA");
  const current = STEPS[step];
  const isFullPage = viewMode === "full";

  return (
    <form
      onSubmit={handleSubmit(onSubmit, onInvalid)}
      onFocus={handleFormFocus}
      onBlur={handleFormBlur}
      className="flex min-w-0 flex-col"
    >
      {/* ── Progress ──────────────────────────────────────────────────────── */}
      <div className="mb-5 flex flex-col gap-3 rounded-xl border bg-muted/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Form view</p>
          <p className="text-xs text-muted-foreground">
            {isFullPage
              ? "All fields are visible on one screen."
              : "Step through the request with guided sections."}
          </p>
        </div>
        <div className="grid grid-cols-2 rounded-lg border bg-background p-1 text-sm">
          <button
            type="button"
            aria-pressed={!isFullPage}
            className={cn(
              "rounded-md px-3 py-1.5 font-medium transition-colors",
              !isFullPage
                ? "bg-primaryCol text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setViewMode("wizard")}
          >
            Wizard
          </button>
          <button
            type="button"
            aria-pressed={isFullPage}
            className={cn(
              "rounded-md px-3 py-1.5 font-medium transition-colors",
              isFullPage
                ? "bg-primaryCol text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setViewMode("full")}
          >
            Full page
          </button>
        </div>
      </div>

      {!isFullPage && <StepIndicator step={step} />}

      {/* ── Step content ──────────────────────────────────────────────────── */}
      <div className="min-w-0 pb-2">
        {!isFullPage && (
          <>
            <div className="mb-4">
              <h2 className="text-lg font-semibold leading-tight">{current.subtitle}</h2>
            </div>
            <StepHint>{current.hint}</StepHint>
          </>
        )}

        {/* Step 0 — Markets */}
        {(isFullPage || step === 0) && (
          <div className={cn(isFullPage && "rounded-xl border bg-background p-5")}>
            {isFullPage && <FormSectionHeader step={0} />}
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
                    className={cn(
                      "relative flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-all",
                      checked
                        ? "border-primaryCol bg-green-50 ring-1 ring-primaryCol"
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
        )}

        {/* Step 1 — Product Info */}
        {(isFullPage || step === 1) && (
          <div className={cn("space-y-4", isFullPage && "mt-4 rounded-xl border bg-background p-5")}>
            {isFullPage && <FormSectionHeader step={1} />}
            <div>
              <FieldLabel>SKU Number</FieldLabel>
              <Input placeholder="e.g. 60113" {...register("skuNumber")} />
              <FieldError message={errors.skuNumber?.message} />
            </div>
            <div>
              <FieldLabel>Product Name</FieldLabel>
              <Input
                placeholder="e.g. Renew Intensive Skin Therapy"
                {...register("productName")}
              />
              <FieldError message={errors.productName?.message} />
            </div>
          </div>
        )}

        {/* Step 2 — Descriptions */}
        {(isFullPage || step === 2) && (
          <div className={cn("space-y-5", isFullPage && "mt-4 rounded-xl border bg-background p-5")}>
            {isFullPage && <FormSectionHeader step={2} />}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <FieldLabel>Short Description</FieldLabel>
                {bothUSandCA && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                    <Switch
                      checked={separateCAShortDescription}
                      onCheckedChange={setSeparateCAShortDescription}
                      className="scale-75"
                    />
                    Different short description for Canada
                  </label>
                )}
              </div>
              {separateCAShortDescription && bothUSandCA && (
                <p className="text-xs font-medium text-muted-foreground mb-1">United States</p>
              )}
              <Textarea
                className="min-h-20 text-sm"
                placeholder="e.g. Restore, replenish, and rejuvenate your skin's moisture."
                {...register("shortDescriptionenUS", { required: "Short description is required" })}
              />
              <FieldError message={errors.shortDescriptionenUS?.message} />

              {separateCAShortDescription && bothUSandCA && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Canada</p>
                  <Textarea
                    className="min-h-20 text-sm"
                    placeholder="Canadian short description (if different)"
                    {...register("shortDescriptionenCA")}
                  />
                </div>
              )}
            </div>

            <div>
              <FieldLabel>Text Long Description</FieldLabel>
              <Controller
                control={control}
                name="longDescription"
                rules={{ required: "Text Long Description is required" }}
                render={({ field }) => (
                  <RichTextEditor
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    placeholder="Describe the product in detail…"
                    onFocus={() => onFieldFocus?.("longDescription")}
                    onBlur={() => onFieldFocus?.(null)}
                  />
                )}
              />
              <FieldError message={errors.longDescription?.message} />
            </div>
          </div>
        )}

        {/* Step 3 — Pricing (Market Details) */}
        {(isFullPage || step === 3) && (
          <div className={cn(isFullPage && "mt-4 rounded-xl border bg-background p-5")}>
            {isFullPage && <FormSectionHeader step={3} />}
            {cultures.length > 0 ? (
              <div className="flex flex-col gap-4">
                {cultures.map((culture) => (
                  <MarketDetailBlock
                    key={culture}
                    culture={culture}
                    control={control}
                    register={register}
                    watch={watch}
                    setValue={setValue}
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
                  onClick={() => {
                    setStep(0);
                    setViewMode("wizard");
                  }}
                >
                  Go back and select markets
                </Button>
              </Card>
            )}
          </div>
        )}

        {/* Step 4 — Related Products */}
        {(isFullPage || step === 4) && (
          <div className={cn("space-y-5", isFullPage && "mt-4 rounded-xl border bg-background p-5")}>
            {isFullPage && <FormSectionHeader step={4} />}
            <div>
              <FieldLabel optional>Recommended Products</FieldLabel>
              <SkuChipInput
                value={recommendedProducts}
                onChange={setRecommendedProducts}
                placeholder="e.g. 119, 6601…"
              />
            </div>
            <div className="pt-4 border-t">
              <FieldLabel optional>Accessories</FieldLabel>
              <p className="text-xs text-muted-foreground mb-2">
                Add-on products shown in the accessories panel on the PDP.
              </p>
              <SkuChipInput
                value={accessories}
                onChange={setAccessories}
                placeholder="e.g. 119, 6601…"
              />
            </div>
          </div>
        )}

        {/* Step 5 — Finalize */}
        {(isFullPage || step === 5) && (
          <div className={cn("space-y-5", isFullPage && "mt-4 rounded-xl border bg-background p-5")}>
            {isFullPage && <FormSectionHeader step={5} />}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div data-field="stamp">
                <FieldLabel optional>Stamp</FieldLabel>
                <p className="text-xs text-muted-foreground mb-1.5">
                  Small label shown near the product title.
                </p>
                <Select
                  value={watch("stamp") ?? ""}
                  onValueChange={(v) =>
                    setValue("stamp", v as Stamp, { shouldValidate: true })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(Stamp).map((s) => (
                      <SelectItem key={s} value={s}>{toTitleCase(s)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div data-field="offSaleMessage">
                <FieldLabel optional>Off Sale Messaging</FieldLabel>
                <p className="text-xs text-muted-foreground mb-1.5">
                  Message shown when stock is unavailable.
                </p>
                <Select
                  value={watch("offSaleMessage") ?? ""}
                  onValueChange={(v) =>
                    setValue("offSaleMessage", v as OffSaleMessage, { shouldValidate: true })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(OffSaleMessage).map((m) => (
                      <SelectItem key={m} value={m}>{toTitleCase(m)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Navigation footer ─────────────────────────────────────────────── */}
      {saveMessage && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "mt-4 flex items-start gap-2 rounded-lg border px-4 py-3 text-sm",
            saveState === "saving" && "border-primaryCol/25 bg-primaryCol/5 text-primaryCol",
            saveState === "saved" && "border-primaryCol/25 bg-primaryCol/5 text-primaryCol",
            saveState === "error" && "border-destructive/25 bg-destructive/10 text-destructive"
          )}
        >
          {saveState === "saving" && <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />}
          {saveState === "saved" && <Check className="mt-0.5 h-4 w-4 shrink-0" />}
          {saveState === "error" && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{saveMessage}</span>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3 rounded-xl bg-primaryCol px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <Button
          type="button"
          variant="ghost"
          className="gap-1 text-white hover:bg-white/10 hover:text-white"
          disabled={submitting}
          onClick={
            isFullPage || step === 0
              ? () => router.push(`/workRequest/${workRequestId}`)
              : () => setStep((s) => s - 1)
          }
        >
          {isFullPage || step === 0 ? (
            "Cancel"
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" />
              Back
            </>
          )}
        </Button>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <span className="text-xs text-white/70">
            {isFullPage ? "Full page view" : `Step ${step + 1} of ${STEPS.length}`}
          </span>

          {!isFullPage && step < STEPS.length - 1 ? (
            <Button
              type="button"
              onClick={advance}
              disabled={submitting}
              className="bg-white text-primaryCol hover:bg-white/90 gap-1 font-semibold"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={submitting}
              className="gap-2 bg-white text-primaryCol hover:bg-white/90 font-semibold"
            >
              {submitting ? "Saving…" : "Save SKU"}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
