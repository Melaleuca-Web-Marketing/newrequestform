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
import RichTextEditor from "@/components/ui/rich-text-editor";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "next/navigation";
import { useForm, SubmitHandler, Controller } from "react-hook-form";
import { WorkRequestFormData } from "@/components/workRequest/WorkRequestTypes";
import Link from "next/link";
import { toast } from "sonner";
import {
  CheckCircle2,
  CircleDot,
  Package,
  User,
  CalendarDays,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FlagLabel } from "@/components/ui/flag-label";
import { getWorkRequestCountryFlag } from "@/lib/flags";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";
import {
  getDepartmentLabel,
  getVisibleWorkItemTypeIds,
  type DepartmentId,
  type WorkItemTypeId,
} from "@/lib/userPreferences";
import {
  DEFAULT_WORK_REQUEST_DEPARTMENT,
  WORK_REQUEST_COUNTRIES,
  WORK_REQUEST_DEPARTMENTS,
  WORK_REQUEST_CHANNELS,
  type WorkRequestDepartment,
} from "@/lib/workRequestMetadata";
import {
  getWorkItemRequestType,
  WORK_ITEM_REQUEST_CATEGORIES,
  WORK_ITEM_REQUEST_TYPE_BY_ID,
  type WorkItemRequestTypeDefinition,
} from "@/lib/workItemRequestTypes";

// ── Steps sidebar ─────────────────────────────────────────────────

const STEPS = [
  {
    number: 1,
    label: "Create your request",
    description:
      "Choose the work item you need, then add a clear title and contact details so the team knows who is asking and what it's for.",
    active: true,
    done: false,
  },
  {
    number: 2,
    label: "Complete the work item",
    description:
      "After creating the request, you'll go directly to the selected form to add the specific details the team needs to start work.",
    active: false,
    done: false,
  },
];

const TIPS = [
  { icon: FileText, text: "A descriptive title (e.g. 'NA March Open Stock')" },
  { icon: User, text: "Your name and Melaleuca email address" },
  { icon: CalendarDays, text: "A go-live date if the request is time-sensitive" },
  { icon: Package, text: "Details ready for the work item you choose" },
];

function profileDepartmentToWorkRequestDepartment(
  department: DepartmentId | ""
): WorkRequestDepartment {
  const label = getDepartmentLabel(department);
  return WORK_REQUEST_DEPARTMENTS.includes(label as WorkRequestDepartment)
    ? (label as WorkRequestDepartment)
    : DEFAULT_WORK_REQUEST_DEPARTMENT;
}

function getUrlWorkItemType() {
  if (typeof window === "undefined") return null;

  return getWorkItemRequestType(
    new URLSearchParams(window.location.search).get("workItemType")
  );
}

function ProcessSidebar() {
  return (
    <aside className="w-full shrink-0 self-start flex flex-col gap-5 lg:sticky lg:top-20 lg:w-72 lg:gap-7">
      {/* How it works */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-4">
          How it works
        </p>
        <ol className="flex flex-col gap-5">
          {STEPS.map((step, i) => (
            <li key={step.number} className="flex gap-3">
              {/* Step dot + connector */}
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div
                  className={cn(
                    "flex items-center justify-center w-7 h-7 rounded-full border-2 transition-colors",
                    step.active
                      ? "border-primaryCol bg-primaryCol text-white"
                      : "border-muted-foreground/60 text-muted-foreground"
                  )}
                >
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : step.active ? (
                    <CircleDot className="h-4 w-4" />
                  ) : (
                    <span className="text-xs font-bold">{step.number}</span>
                  )}
                </div>
                {i < STEPS.length - 1 && (
                  <div className="w-px flex-1 min-h-8 bg-border" />
                )}
              </div>

              {/* Step content */}
              <div className="pb-2 min-w-0">
                <p
                  className={cn(
                    "font-semibold text-sm leading-tight mb-1",
                    step.active
                      ? "text-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  {step.label}
                  {step.active && (
                    <span className="ml-2 text-[10px] font-bold uppercase tracking-wide bg-primaryCol text-white px-1.5 py-0.5 rounded-full align-middle">
                      You are here
                    </span>
                  )}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* What to have ready */}
      <div className="rounded-xl border bg-muted/30 px-4 py-4">
        <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
          What to have ready
        </p>
        <ul className="flex flex-col gap-2.5">
          {TIPS.map((tip, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <tip.icon className="h-4 w-4 text-primaryCol shrink-0 mt-0.5" />
              <span className="text-sm text-muted-foreground leading-snug">
                {tip.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

// ── Page ──────────────────────────────────────────────────────────

export default function NewWorkRequest() {
  const router = useRouter();
  const { loaded: profileLoaded, profile } = useUserProfilePreferences();
  const [selectedWorkItemTypeId, setSelectedWorkItemTypeId] = useState(
    () => getUrlWorkItemType()?.id ?? ""
  );
  const selectedWorkItemType = getWorkItemRequestType(selectedWorkItemTypeId);
  const visibleWorkItemTypeIds = useMemo(
    () => getVisibleWorkItemTypeIds(profile.department),
    [profile.department]
  );
  const firstWorkItemCategories = useMemo(
    () =>
      WORK_ITEM_REQUEST_CATEGORIES.map((category) => ({
        ...category,
        types: category.itemIds
          .map((id) => WORK_ITEM_REQUEST_TYPE_BY_ID.get(id))
          .filter(
            (type): type is WorkItemRequestTypeDefinition =>
              type !== undefined && visibleWorkItemTypeIds.includes(type.id)
          ),
      })).filter((category) => category.types.length > 0),
    [visibleWorkItemTypeIds]
  );

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<WorkRequestFormData>({
    defaultValues: {
      requestedWorkItemType: selectedWorkItemType?.id ?? "",
      country: "",
      department: profileDepartmentToWorkRequestDepartment(profile.department),
      channel: selectedWorkItemType?.channel ?? "",
      customerContacts: "",
      mandatoryDate: "",
      notes: "",
    },
  });

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (selectedWorkItemTypeId) return;

    const queryWorkItemType = getUrlWorkItemType();
    if (!queryWorkItemType || !visibleWorkItemTypeIds.includes(queryWorkItemType.id)) {
      return;
    }

    setValue("requestedWorkItemType", queryWorkItemType.id, {
      shouldDirty: false,
      shouldValidate: true,
    });
    setSelectedWorkItemTypeId(queryWorkItemType.id);
    setValue("channel", queryWorkItemType.channel, {
      shouldDirty: false,
      shouldValidate: true,
    });
  }, [selectedWorkItemTypeId, setValue, visibleWorkItemTypeIds]);

  useEffect(() => {
    if (!profileLoaded) return;

    if (profile.name && !getValues("requesterName")) {
      setValue("requesterName", profile.name);
    }

    if (profile.email && !getValues("requesterEmail")) {
      setValue("requesterEmail", profile.email);
    }

    const profileDepartment = profileDepartmentToWorkRequestDepartment(
      profile.department
    );

    if (
      !getValues("department") ||
      getValues("department") === DEFAULT_WORK_REQUEST_DEPARTMENT
    ) {
      setValue("department", profileDepartment, {
        shouldDirty: false,
        shouldValidate: true,
      });
    }

    const currentWorkItemType =
      getValues("requestedWorkItemType") || selectedWorkItemTypeId;
    const currentWorkItemIsVisible =
      !currentWorkItemType ||
      visibleWorkItemTypeIds.includes(currentWorkItemType as WorkItemTypeId);

    if (!currentWorkItemIsVisible) {
      setSelectedWorkItemTypeId("");
      setValue("requestedWorkItemType", "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue("channel", "", { shouldDirty: true, shouldValidate: true });
    }
  }, [
    getValues,
    profile.department,
    profile.email,
    profile.name,
    profileLoaded,
    selectedWorkItemTypeId,
    setValue,
    visibleWorkItemTypeIds,
  ]);

  function handleFirstWorkItemChange(value: string) {
    const workItemType = getWorkItemRequestType(value);

    setValue("requestedWorkItemType", value, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setSelectedWorkItemTypeId(value);

    if (workItemType) {
      setValue("channel", workItemType.channel, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  }

  const onSubmit: SubmitHandler<WorkRequestFormData> = async (data) => {
    setSaving(true);

    try {
      const firstWorkItemType = getWorkItemRequestType(data.requestedWorkItemType);

      if (!firstWorkItemType) {
        throw new Error("A work item type is required");
      }

      const response = await fetch("/api/workRequest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      });

      if (!response.ok) {
        throw new Error(`Failed to create request (${response.status})`);
      }

      const createdRequest = (await response.json()) as { id?: number };
      if (typeof createdRequest.id !== "number") {
        throw new Error("Request created without an id");
      }

      router.push(firstWorkItemType.href(String(createdRequest.id)));
    } catch (error) {
      console.error("Create work request failed", error);
      toast.error("Unable to create work request. Please try again.");
      setSaving(false);
    }
  };

  return (
    <main className="px-4 max-w-5xl mx-auto py-6 sm:px-6 lg:py-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10 lg:items-start">
        {/* Left: process overview */}
        <ProcessSidebar />

        {/* Right: form */}
        <div className="flex-1 min-w-0">
          <Card className="px-4 py-5 sm:px-6 sm:py-6">
            <form onSubmit={handleSubmit(onSubmit)}>
              <FieldSet>
                <div className="mb-1">
                  <h2 className="font-bold text-2xl">Create New Work Request</h2>
                  <FieldDescription>
                    Step 1 of 2 - Fill in the request details and choose the work item to start with.
                  </FieldDescription>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field className="md:col-span-2">
                    <FieldLabel htmlFor="requestedWorkItemType">
                      Work Item *
                    </FieldLabel>
                    <Select
                      name="requestedWorkItemType"
                      value={selectedWorkItemTypeId}
                      onValueChange={handleFirstWorkItemChange}
                    >
                      <SelectTrigger id="requestedWorkItemType" className="w-full">
                        <SelectValue placeholder="Choose work item..." />
                      </SelectTrigger>
                      <SelectContent>
                        {firstWorkItemCategories.map((category, categoryIndex) => (
                          <Fragment key={category.label}>
                            {categoryIndex > 0 && <SelectSeparator />}
                            <SelectGroup>
                              <SelectLabel className="font-semibold uppercase tracking-wide">
                                {category.label}
                              </SelectLabel>
                              {category.types.map((type) => (
                                <SelectItem key={type.id} value={type.id}>
                                  {type.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </Fragment>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="hidden"
                      {...register("requestedWorkItemType", {
                        required: "Choose a work item for this request",
                      })}
                    />
                    <FieldDescription>
                      This starts the request with the selected work item and
                      sets the default channel.
                    </FieldDescription>
                    <FieldError
                      errors={
                        errors.requestedWorkItemType
                          ? [errors.requestedWorkItemType]
                          : undefined
                      }
                    />
                  </Field>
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
                        errors.requesterName
                          ? [errors.requesterName]
                          : undefined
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
                        errors.requesterEmail
                          ? [errors.requesterEmail]
                          : undefined
                      }
                    />
                  </Field>
                  <Field className="md:col-span-2">
                    <FieldLabel htmlFor="customerContacts">
                      Shared Contacts
                    </FieldLabel>
                    <Textarea
                      id="customerContacts"
                      placeholder="one.person@melaleuca.com&#10;Jane Doe <jane.doe@melaleuca.com>"
                      rows={3}
                      {...register("customerContacts")}
                    />
                    <FieldDescription>
                      Optional. Add one email per line for people who should also be able to view and update this request.
                    </FieldDescription>
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="mandatoryDate">Go-Live Date *</FieldLabel>
                    <Controller
                      control={control}
                      name="mandatoryDate"
                      rules={{ required: "Go-live date is required" }}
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
                    <FieldError
                      errors={
                        errors.mandatoryDate ? [errors.mandatoryDate] : undefined
                      }
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="country">Country *</FieldLabel>
                    <Select
                      name="country"
                      value={watch("country") || ""}
                      onValueChange={(value) =>
                        setValue("country", value, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                    >
                      <SelectTrigger id="country" className="w-full">
                        <SelectValue placeholder="Select a country or market..." />
                      </SelectTrigger>
                      <SelectContent>
                        {WORK_REQUEST_COUNTRIES.map((country) => (
                          <SelectItem key={country} value={country}>
                            <FlagLabel flag={getWorkRequestCountryFlag(country)}>
                              {country}
                            </FlagLabel>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="hidden"
                      {...register("country", {
                        required: "Country is required",
                      })}
                    />
                    <FieldError
                      errors={errors.country ? [errors.country] : undefined}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="department">Department</FieldLabel>
                    <Select
                      name="department"
                      value={watch("department") || DEFAULT_WORK_REQUEST_DEPARTMENT}
                      onValueChange={(value) =>
                        setValue("department", value, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                    >
                      <SelectTrigger id="department" className="w-full">
                        <SelectValue placeholder="Select a department..." />
                      </SelectTrigger>
                      <SelectContent>
                        {WORK_REQUEST_DEPARTMENTS.map((department) => (
                          <SelectItem key={department} value={department}>
                            {department}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="hidden"
                      {...register("department", {
                        required: "Department is required",
                      })}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="channel">Channel *</FieldLabel>
                    <Select
                      name="channel"
                      value={watch("channel") || ""}
                      onValueChange={(value) =>
                        setValue("channel", value, { shouldDirty: true, shouldValidate: true })
                      }
                    >
                      <SelectTrigger id="channel" className="w-full">
                        <SelectValue placeholder="Select a channel..." />
                      </SelectTrigger>
                      <SelectContent>
                        {WORK_REQUEST_CHANNELS.map((channel) => (
                          <SelectItem key={channel} value={channel}>
                            {channel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="hidden"
                      {...register("channel", {
                        required: "Channel is required",
                      })}
                    />
                    <FieldError
                      errors={errors.channel ? [errors.channel] : undefined}
                    />
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="notes">
                    Description
                  </FieldLabel>
                  <RichTextEditor
                    value={watch("notes") || ""}
                    onChange={(notes) =>
                      setValue("notes", notes, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Add a description, formatting, links, or images for the ADO handoff..."
                    className="overflow-hidden"
                  />
                </Field>

                <div className="flex flex-col-reverse gap-3 sm:flex-row">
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
                      <p>Create request and add work item</p>
                    )}
                  </Button>
                  <Button type="button" variant="outline" className="sm:w-auto" asChild>
                    <Link href="/">Cancel</Link>
                  </Button>
                </div>
              </FieldSet>
            </form>
          </Card>
        </div>
      </div>
    </main>
  );
}
