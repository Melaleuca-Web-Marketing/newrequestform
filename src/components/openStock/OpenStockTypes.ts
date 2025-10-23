import z from "zod";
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
  shortDescription: z.string().min(1, "Short description is required"),
  longDescription: z.string().min(1, "Long description is required"),
});
export type OpenStockSKUFormData = z.infer<typeof OpenStockSKUFormSchema>;
