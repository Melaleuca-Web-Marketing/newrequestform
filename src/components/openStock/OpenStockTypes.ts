import z from "zod";
import type { Prisma } from "@prisma/client";
import { Stamp, OffSaleMessage, Culture } from "@prisma/client";

export const OpenStockSKUFormSchema = z.object({
  cultures: z
    .nativeEnum(Culture)
    .array()
    .min(1, "At least one culture must be selected"),
  skuNumber: z.string().min(1, "SKU Number is required"),
  productName: z.string().min(1, "Product Name is required"),
  stamp: z.nativeEnum(Stamp).optional(),
  offSaleMessage: z.nativeEnum(OffSaleMessage).optional(),
  shortDescriptionenUS: z.string().min(1, "Short description is required"),
  shortDescriptionenCA: z.string().optional(),
  longDescription: z.string().min(1, "Text Long Description is required"),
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
  recommendedProducts: z.string(z.array(z.string())).optional(),
  accessories: z.string(z.array(z.string())).optional(),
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
};
