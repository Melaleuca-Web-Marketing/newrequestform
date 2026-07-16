import z from "zod";
import type { Prisma } from "@prisma/client";

const MARKET_CULTURES = ["enUS", "enCA", "esMX"] as const;
export const CULTURE_VALUES = [
  "enUS",
  "esUS",
  "enCA",
  "frCA",
  "esMX",
  "enGB",
  "enIE",
  "nlNL",
  "deDE",
  "plPL",
  "ltLT",
] as const;
export const STAMP_VALUES = [
  "NONE",
  "LIMITED_TIME",
  "SAVINGS_PACK",
  "NEW",
  "WHILE_SUPPLIES_LAST",
  "SPECIAL_OFFER",
  "BLACK_WEEK",
  "LIMITED_SHELF_LIFE",
] as const;
export const OFF_SALE_MESSAGE_VALUES = [
  "SOLD_OUT",
  "TEMPORARILY_UNAVAILABLE",
] as const;

export type Culture = (typeof CULTURE_VALUES)[number];
export type Stamp = (typeof STAMP_VALUES)[number];
export type OffSaleMessage = (typeof OFF_SALE_MESSAGE_VALUES)[number];

export const OpenStockSKUFormSchema = z.object({
  cultures: z
    .enum(CULTURE_VALUES)
    .array()
    .min(1, "At least one culture must be selected"),
  skuNumber: z.string().trim().min(1, "SKU Number is required"),
  productName: z.string().trim().min(1, "Product Name is required"),
  stamp: z.enum(STAMP_VALUES).optional(),
  offSaleMessage: z.enum(OFF_SALE_MESSAGE_VALUES).optional(),
  shortDescriptionenUS: z.string().trim().min(1, "Short description is required"),
  shortDescriptionenCA: z.string().optional(),
  longDescription: z.string().trim().min(1, "Text Long Description is required"),
  longDescriptionenCA: z.string().optional(),
  longDescriptionesMX: z.string().optional(),
  isPdpRequested: z.boolean().optional(),
  pdpWorkRequest: z.string().optional(),
  savingsAmountenUS: z.string().optional(),
  savingsAmountesMX: z.string().optional(),
  savingsAmountenCA: z.string().optional(),
  onSaleDateenUS: z.string().optional(),
  onSaleDateenCA: z.string().optional(),
  onSaleDateesMX: z.string().optional(),
  offSaleDateenUS: z.string().optional(),
  offSaleDateenCA: z.string().optional(),
  offSaleDateesMX: z.string().optional(),
  unitOfMeasureValueenUS: z.string().optional(),
  unitOfMeasureValueenCA: z.string().optional(),
  unitOfMeasureValueesMX: z.string().optional(),
  unitOfMeasureTitleenUS: z.string().optional(),
  unitOfMeasureTitleenCA: z.string().optional(),
  unitOfMeasureTitleesMX: z.string().optional(),
  recommendedProducts: z.array(z.string()).optional(),
  accessories: z.array(z.string()).optional(),
  // Product Images — sourcing map for designers
  imageSkusUS: z.string().optional(),
  imageHeroPathUS: z.string().optional(),
  imageGlamourPathsUS: z.string().optional(),
  imageSkusCA: z.string().optional(),
  imageHeroPathCA: z.string().optional(),
  imageGlamourPathsCA: z.string().optional(),
  labelInfoUS: z.string().optional(),
  labelPackagingPathUS: z.string().optional(),
  labelPackagingPathCA: z.string().optional(),
  // Free-text notes for anything not captured by the structured fields.
  notes: z.string().optional(),
}).superRefine((data, ctx) => {
  for (const culture of MARKET_CULTURES) {
    const onSale = data[`onSaleDate${culture}`];
    const offSale = data[`offSaleDate${culture}`];
    if (onSale && offSale && new Date(offSale) < new Date(onSale)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [`offSaleDate${culture}`],
        message: "On sale end date must be on or after the start date",
      });
    }
  }
});
export type OpenStockSKUFormData = z.infer<typeof OpenStockSKUFormSchema>;

type OSWithRels = Prisma.OpenStockGetPayload<{
  include: {
    content: true;
    accessories: true;
    recommendedProducts: true;
    OpenStockSKUHistory: true;
    workRequestItem: {
      include: {
        workRequest: true;
      };
    };
  };
}>;

export type OpenStockDTO = Omit<
  OSWithRels,
  "createdAt" | "updatedAt" | "content"
> & {
  createdAt: string;
  updatedAt: string;
  content: Array<
    Omit<
      OSWithRels["content"][number],
      "onSaleDate" | "offSaleDate" | "savingsAmount"
    > & {
      onSaleDate: string | null;
      offSaleDate: string | null;
      savingsAmount: string;
    }
  >;
  history: OSWithRels["OpenStockSKUHistory"];
  currentVersion?: number;
};
