"use client";

import { FormEvent, useRef, useState } from "react";
import { Loader2, MessageSquare, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";

const MAX_SCREENSHOT_SIZE_BYTES = 10 * 1024 * 1024;

export function FeedbackDialog() {
  const { profile } = useUserProfilePreferences();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function resetForm() {
    setMessage("");
    setScreenshot(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleScreenshotChange(file: File | null) {
    if (!file) {
      setScreenshot(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      toast.error("Screenshot must be an image file.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > MAX_SCREENSHOT_SIZE_BYTES) {
      toast.error("Screenshot must be 10 MB or smaller.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setScreenshot(file);
  }

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      toast.error("Add a short note about what can be improved.");
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("message", trimmedMessage);
      formData.append("submitterName", profile.name);
      formData.append("submitterEmail", profile.email);
      formData.append("pageUrl", window.location.href);
      if (screenshot) {
        formData.append("screenshot", screenshot);
      }

      const response = await fetch("/api/feedback", {
        method: "POST",
        body: formData,
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof result?.error === "string"
            ? result.error
            : "Unable to submit feedback."
        );
      }

      toast.success("Feedback submitted.");
      resetForm();
      setOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to submit feedback."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (submitting) return;
        setOpen(nextOpen);
        if (!nextOpen) resetForm();
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <MessageSquare className="h-4 w-4" />
          <span className="hidden sm:inline">Feedback</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="sm:max-w-xl">
        <form onSubmit={submitFeedback} className="space-y-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Submit feedback</AlertDialogTitle>
            <AlertDialogDescription>
              Share an idea, issue, or improvement for this application.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2">
            <Label htmlFor="feedback-message">What can be improved?</Label>
            <Textarea
              id="feedback-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Describe the improvement, issue, or workflow friction..."
              rows={6}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="feedback-screenshot">Screenshot optional</Label>
            <div className="flex flex-col gap-2 rounded-md border bg-muted/20 p-3">
              <input
                ref={fileInputRef}
                id="feedback-screenshot"
                type="file"
                accept="image/*"
                onChange={(event) =>
                  handleScreenshotChange(event.target.files?.[0] ?? null)
                }
                className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primaryCol file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white"
              />
              {screenshot && (
                <div className="flex items-center justify-between gap-3 rounded-md bg-background px-3 py-2 text-sm">
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{screenshot.name}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => {
                      setScreenshot(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    aria-label="Remove screenshot"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                PNG, JPG, or other image files up to 10 MB.
              </p>
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={submitting}>
              Cancel
            </AlertDialogCancel>
            <Button type="submit" className="bg-primaryCol text-white" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Submit feedback
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
