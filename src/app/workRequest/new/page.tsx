import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/datepicker";
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export default function NewWorkRequest() {
  return (
    <main className="px-4 flex items-center justify-center">
      <Card className="px-6">
        <FieldSet>
          <h2 className="font-bold text-2xl">Create new Work Request</h2>
          <FieldDescription>
            This is where you create new requests
          </FieldDescription>
          <div className="grid grid-cols-2 gap-4">
            <Field className="w-100">
              <FieldLabel htmlFor="requesterName">Requester Name</FieldLabel>
              <Input id="requesterName" placeholder="Jane Doe" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="requesterEmail">Requester Email</FieldLabel>
              <Input
                id="requesterEmail"
                placeholder="jane@company.com"
                required
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field>
              <FieldLabel htmlFor="dueDate">Due Date (optional)</FieldLabel>
              <DatePicker />
            </Field>
            <Field>
              <FieldLabel htmlFor="workRequest">ADO Work Request #</FieldLabel>
              <Input id="workRequest" placeholder="000000" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="userStory">
                User Story # (optional)
              </FieldLabel>
              <Input id="userStory" placeholder="000000" required />
            </Field>
          </div>
          <FieldLabel htmlFor="notes">Additional Notes (optional)</FieldLabel>
          <Textarea id="notes" rows={6} className="h-32" />
          <Button className="bg-primaryCol text-white">Submit Request</Button>
        </FieldSet>
      </Card>
    </main>
  );
}
