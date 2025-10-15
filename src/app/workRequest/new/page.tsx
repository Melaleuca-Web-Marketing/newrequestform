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
import { useRouter } from "next/navigation";

export default function NewWorkRequest() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [adoRequest, setAdoRequest] = useState("");
  const [userStory, setUserStory] = useState("");
  const [notes, setNotes] = useState("");

  // Saving state disables the submit button when the form is submitted to stop double submissions
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      fetch("/api/workRequest", {
        method: "POST",
        body: JSON.stringify({
          name,
          email,
          dueDate,
          adoRequest,
          userStory,
          notes,
        }),
      })
        .then((res) => res.json())
        .then((data) => router.push(`/workRequest/${data.id}`));
    } catch (error) {
      alert(error);
      setSaving(false);
    }
  };

  return (
    <main className="px-4 flex items-center justify-center">
      <Card className="px-6">
        <FieldSet>
          <h2 className="font-bold text-2xl">Create New Work Request</h2>
          <FieldDescription>
            This is where you create new requests
          </FieldDescription>
          <div className="grid grid-cols-2 gap-4">
            <Field className="w-100">
              <FieldLabel htmlFor="requesterName">Requester Name</FieldLabel>
              <Input
                id="requesterName"
                placeholder="Jane Doe"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="requesterEmail">Requester Email</FieldLabel>
              <Input
                id="requesterEmail"
                placeholder="jane@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field>
              <FieldLabel htmlFor="dueDate">Due Date (optional)</FieldLabel>
              <DatePicker date={dueDate} setDate={setDueDate} />
            </Field>
            <Field>
              <FieldLabel htmlFor="workRequest">ADO Work Request #</FieldLabel>
              <Input
                id="workRequest"
                placeholder="000000"
                required
                value={adoRequest}
                onChange={(e) => setAdoRequest(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="userStory">
                User Story # (optional)
              </FieldLabel>
              <Input
                id="userStory"
                placeholder="000000"
                required
                value={userStory}
                onChange={(e) => setUserStory(e.target.value)}
              />
            </Field>
          </div>
          <FieldLabel htmlFor="notes">Additional Notes (optional)</FieldLabel>
          <Textarea
            id="notes"
            rows={6}
            className="h-32"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button
            onClick={handleSubmit}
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
      </Card>
    </main>
  );
}
