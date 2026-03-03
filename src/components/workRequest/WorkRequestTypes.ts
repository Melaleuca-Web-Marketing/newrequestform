import z from "zod";

export const WorkRequestSchema = z.object({
  title: z.string(),
  requesterName: z.string(),
  requesterEmail: z.string(),
  country: z.string({ required_error: "A country is required." }),
  department: z.string(),
  mandatoryDate: z.string(),
  channel: z
    .string({ required_error: "A channel is required." })
    .min(1, "A channel is required."),
  notes: z.string(),
});
export type WorkRequestFormData = z.infer<typeof WorkRequestSchema>;
