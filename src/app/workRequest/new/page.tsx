"use client";

import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/datepicker";
import {
  Field,
  FieldDescription,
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

export default function NewWorkRequest() {
  const router = useRouter();

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
  } = useForm<WorkRequestFormData>();

  // Saving state disables the submit button when the form is submitted to stop double submissions
  const [saving, setSaving] = useState(false);

  const createWorkItem = async () => {
    fetch("/api/ado/create", {
      method: "POST",
      body: JSON.stringify({ user: "trevor" }),
    }).then((res) => console.log(res));
  };

  const onSubmit: SubmitHandler<WorkRequestFormData> = async (data) => {
    setSaving(true);

    try {
      const response = await fetch("/api/workRequest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          data,
        }),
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
      alert("Unable to create work request. Please try again.");
      setSaving(false);
    }
  };

  return (
    <main className="px-4 flex items-center justify-center">
      <Card className="px-6">
        <form onSubmit={handleSubmit(onSubmit)}>
          <FieldSet>
            <h2 className="font-bold text-2xl">Create New Work Request</h2>
            <FieldDescription>
              This is where you create new requests
            </FieldDescription>

            <div className="grid grid-cols-2 gap-4">
              <Field className="w-100">
                <FieldLabel htmlFor="requestTitle">Request Title</FieldLabel>
                <Input
                  id="requestTitle"
                  placeholder="NA March 1 Open Stock SKUs"
                  {...register("title")}
                  required
                />
              </Field>
              <Field className="w-100">
                <FieldLabel htmlFor="requesterName">Requester Name</FieldLabel>
                <Input
                  id="requesterName"
                  placeholder="Jane Doe"
                  required
                  {...register("requesterName")}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="requesterEmail">
                  Requester Email
                </FieldLabel>
                <Input
                  id="requesterEmail"
                  placeholder="jane@company.com"
                  {...register("requesterEmail")}
                  required
                />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Field>
                <FieldLabel htmlFor="dueDate">Mandatory Date</FieldLabel>
                <Controller
                  control={control}
                  name="mandatoryDate"
                  render={({ field }) => {
                    const dateValue = field.value
                      ? new Date(field.value as string)
                      : undefined;
                    return (
                      <div className="mb-2">
                        <DatePicker
                          date={dateValue}
                          setDate={(d) =>
                            field.onChange(d ? d.toISOString() : "")
                          }
                        />
                      </div>
                    );
                  }}
                />
              </Field>
              <FieldLabel htmlFor="country">Country</FieldLabel>
              <Select
                name="country"
                value={watch("country") || ""}
                onValueChange={(value) => {
                  setValue("country", value, { shouldValidate: true });
                }}
              >
                <SelectTrigger className="w-full mt-4">
                  <SelectValue placeholder="Select a country..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem key="us" value="us">
                    United States
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <FieldLabel htmlFor="notes">Additional Notes (optional)</FieldLabel>
            <Textarea
              id="notes"
              rows={6}
              className="h-32"
              {...register("notes")}
            />
            <Button
              type="submit"
              value="submit"
              className="bg-primaryCol text-white"
              disabled={saving}
            >
              {/* If the form is saving, show the spinner and "Saving..." text */}
              {saving && (
                <>
                  <Spinner />
                  <p>Saving...</p>
                </>
              )}
              {!saving && <p>Submit Request</p>}
            </Button>
            <Button type="button" onClick={createWorkItem}>
              Create
            </Button>
          </FieldSet>
        </form>
      </Card>
    </main>
  );
}
