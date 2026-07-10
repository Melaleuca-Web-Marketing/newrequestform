import z from "zod";

export const WorkRequestSchema = z.object({
  requestedWorkItemType: z.string().min(1),
  title: z.string().min(1),
  requesterName: z.string().min(1),
  requesterEmail: z.string().min(1),
  customerContacts: z.string().optional(),
  country: z.string().min(1),
  department: z.string().min(1),
  mandatoryDate: z.string().min(1),
  channel: z.string().min(1),
  notes: z.string(),
});
export type WorkRequestFormData = z.infer<typeof WorkRequestSchema>;
