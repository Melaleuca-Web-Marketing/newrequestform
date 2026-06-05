"use client";

import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/datepicker";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "next/navigation";
import { useForm, SubmitHandler, Controller } from "react-hook-form";
import { WorkRequestFormData } from "@/components/workRequest/WorkRequestTypes";
import Link from "next/link";
import { toast } from "sonner";

export default function NewWorkRequest() {
  const router = useRouter();

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useForm<WorkRequestFormData>();

  const [saving, setSaving] = useState(false);

  const onSubmit: SubmitHandler<WorkRequestFormData> = async (data) => {
    setSaving(true);

    try {
      const response = await fetch("/api/workRequest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ data }),
      });

      if (!response.ok) {
        throw new Error(`Failed to create request (${response.status})`);
      }

      const createdRequest = (await response.json()) as { id?: number };
      if (typeof createdRequest.id !== "number") {
        throw new Error("Request created without an id");
      }

      router.push(`/workRequest/${createdRequest.id}`);
    } catch (error) {
      console.error("Create work request failed", error);
      toast.error("Unable to create work request. Please try again.");
      setSaving(false);
    }
  };

  return (
    <main className="px-4 flex items-center justify-center py-6">
      <Card className="px-6 w-full max-w-2xl">
        <form onSubmit={handleSubmit(onSubmit)}>
          <FieldSet>
            <div>
              <h2 className="font-bold text-2xl">Create New Work Request</h2>
              <FieldDescription>
                Submit a new request for the web marketing team. Fields marked
                with * are required.
              </FieldDescription>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="title">Request Title *</FieldLabel>
                <Input
                  id="title"
                  placeholder="NA March 1 Open Stock SKUs"
                  {...register("title", { required: "Title is required" })}
                />
                <FieldError
                  errors={errors.title ? [errors.title] : undefined}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="requesterName">
                  Requester Name *
                </FieldLabel>
                <Input
                  id="requesterName"
                  placeholder="Jane Doe"
                  {...register("requesterName", {
                    required: "Name is required",
                  })}
                />
                <FieldError
                  errors={
                    errors.requesterName ? [errors.requesterName] : undefined
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="requesterEmail">
                  Requester Email *
                </FieldLabel>
                <Input
                  id="requesterEmail"
                  type="email"
                  placeholder="jane@melaleuca.com"
                  {...register("requesterEmail", {
                    required: "Email is required",
                  })}
                />
                <FieldError
                  errors={
                    errors.requesterEmail ? [errors.requesterEmail] : undefined
                  }
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="mandatoryDate">Mandatory Date</FieldLabel>
                <Controller
                  control={control}
                  name="mandatoryDate"
                  render={({ field }) => {
                    const dateValue = field.value
                      ? new Date(field.value as string)
                      : undefined;
                    return (
                      <DatePicker
                        date={dateValue}
                        setDate={(d) =>
                          field.onChange(d ? d.toISOString() : "")
                        }
                      />
                    );
                  }}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="country">Country</FieldLabel>
                <Select
                  name="country"
                  value={watch("country") || ""}
                  onValueChange={(value) =>
                    setValue("country", value, { shouldValidate: true })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a country..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="us">United States</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="notes">
                Additional Notes (optional)
              </FieldLabel>
              <Textarea
                id="notes"
                rows={6}
                className="h-32"
                {...register("notes")}
              />
            </Field>

            <div className="flex gap-3">
              <Button
                type="submit"
                className="bg-primaryCol text-white flex-1"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Spinner />
                    <p>Saving...</p>
                  </>
                ) : (
                  <p>Submit Request</p>
                )}
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/">Cancel</Link>
              </Button>
            </div>
          </FieldSet>
        </form>
      </Card>
    </main>
  );
}
