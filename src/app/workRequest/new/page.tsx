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
import {
  WorkRequestFormData,
  WorkRequestSchema,
} from "@/components/workRequest/WorkRequestTypes";
import { Channel } from "@/lib/openStock/constants";
import { toTitleCase } from "@/lib/textUtils";
import { zodResolver } from "@hookform/resolvers/zod";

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

  // Saving state disables the submit button when the form is submitted to stop double submissions
  const [saving, setSaving] = useState(false);

  const onSubmit: SubmitHandler<WorkRequestFormData> = (data, e) => {
    console.log("Submitting");
    e?.preventDefault();
    setSaving(true);
    try {
      fetch("/api/workRequest", {
        method: "POST",
        body: JSON.stringify({
          data,
        }),
      })
        .then((res) => res.json())
        .then((data) => router.push(`/workRequest/${data.id}`));
    } catch {}
  };

  return (
    <main className="px-4 flex items-center justify-center">
      <Card className="px-6 mb-4">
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
                  {...register("requesterName")}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="requesterEmail">
                  Requester Email
                </FieldLabel>
                <Input
                  id="requesterEmail"
                  placeholder="jane@melaleuca.com"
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
                  rules={{ required: "A mandatory date is required." }}
                  render={({ field }) => {
                    const dateValue = field.value
                      ? new Date(field.value as string)
                      : undefined;
                    return (
                      <div className="mb-2">
                        <DatePicker
                          date={dateValue}
                          setDate={(d) =>
                            field.onChange(d ? d.toLocaleString() : "")
                          }
                        />
                      </div>
                    );
                  }}
                />
                {errors.mandatoryDate && (
                  <p className="text-red-500 text-sm">
                    {errors.mandatoryDate.message}
                  </p>
                )}
              </Field>
              <div className="flex flex-col gap-3">
                <FieldLabel htmlFor="country">Country</FieldLabel>
                <Select
                  name="country"
                  required
                  value={watch("country") || ""}
                  onValueChange={(value) => {
                    setValue("country", value, { shouldValidate: true });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a country..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem key="North America" value="North America">
                      North America
                    </SelectItem>
                    <SelectItem key="United States" value="United States">
                      United States
                    </SelectItem>
                    <SelectItem
                      key="United States \ Canada"
                      value="United States \ Canada"
                    >
                      United States \ Canada
                    </SelectItem>
                    <SelectItem key="Mexico" value="Mexico">
                      Mexico
                    </SelectItem>
                  </SelectContent>
                </Select>
                {errors.country && (
                  <p className="text-red-500 text-sm">
                    {errors.country.message}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <FieldLabel htmlFor="channel">Channel</FieldLabel>
                <Select
                  name="channel"
                  value={watch("channel") || ""}
                  onValueChange={(value) => {
                    setValue("channel", value, {
                      shouldValidate: true,
                    });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a channel..." />
                  </SelectTrigger>
                  <SelectContent>
                    {Channel &&
                      Object.values(Channel)
                        .filter((v): v is string => typeof v === "string")
                        .map((channel) => (
                          <SelectItem key={channel} value={channel.toString()}>
                            {toTitleCase(channel.toString())}
                          </SelectItem>
                        ))}
                  </SelectContent>
                </Select>
                {errors.channel && (
                  <p className="text-red-500 text-sm">
                    {errors.channel.message}
                  </p>
                )}
              </div>
            </div>
            <FieldLabel htmlFor="notes">Additional Notes (optional)</FieldLabel>
            <Textarea
              id="notes"
              rows={6}
              className="h-32"
              {...register("notes")}
            />
            <Button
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
          </FieldSet>
        </form>
      </Card>
    </main>
  );
}
