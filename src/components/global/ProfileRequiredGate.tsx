"use client";

import { FormEvent, useMemo, useState } from "react";
import { CircleUserRound } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEPARTMENTS, type DepartmentId } from "@/lib/userPreferences";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function ProfileRequiredGate() {
  const { profile, setProfile } = useUserProfilePreferences();
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [department, setDepartment] = useState<DepartmentId | "">(profile.department);
  const [submitted, setSubmitted] = useState(false);

  const profileIsComplete = useMemo(
    () => Boolean(profile.name.trim() && isValidEmail(profile.email)),
    [profile.email, profile.name]
  );
  const nameError = submitted && !name.trim() ? "Name is required." : "";
  const emailError =
    submitted && !isValidEmail(email)
      ? "A valid email address is required."
      : "";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !isValidEmail(cleanEmail)) return;

    setProfile({
      name: cleanName,
      email: cleanEmail,
      department,
    });
    window.location.reload();
  }

  return (
    <AlertDialog open={!profileIsComplete}>
      <AlertDialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-5">
          <AlertDialogHeader>
            <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-md bg-primaryCol/10 text-primaryCol">
              <CircleUserRound className="h-5 w-5" />
            </div>
            <AlertDialogTitle>Complete your profile</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              Add your name and email so the app can show requests assigned to you or shared with you.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="required-profile-name">Name</Label>
              <Input
                id="required-profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Jane Doe"
                autoComplete="name"
                aria-invalid={Boolean(nameError)}
              />
              {nameError && <p className="text-sm text-destructive">{nameError}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="required-profile-email">Email</Label>
              <Input
                id="required-profile-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="jane@melaleuca.com"
                autoComplete="email"
                aria-invalid={Boolean(emailError)}
              />
              {emailError && <p className="text-sm text-destructive">{emailError}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="required-profile-department">Department</Label>
              <Select
                value={department}
                onValueChange={(value) => setDepartment(value as DepartmentId)}
              >
                <SelectTrigger id="required-profile-department" className="w-full">
                  <SelectValue placeholder="Select a department..." />
                </SelectTrigger>
                <SelectContent>
                  {DEPARTMENTS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Optional. This helps tailor the Quick Add menu.
              </p>
            </div>
          </div>

          <Button type="submit" className="w-full bg-primaryCol text-white">
            Save profile and continue
          </Button>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
