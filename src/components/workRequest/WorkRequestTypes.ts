import z from "zod";
import type { Prisma } from "@prisma/client";

export const WorkRequestSchema = z.object({
  title: z.string(),
  requesterName: z.string(),
  requesterEmail: z.string(),
  country: z.string(),
  department: z.string(),
  mandatoryDate: z.string(),
  channel: z.string(),
  notes: z.string(),
});
export type WorkRequestFormData = z.infer<typeof WorkRequestSchema>;
