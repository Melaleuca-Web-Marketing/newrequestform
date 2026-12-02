"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ClipboardCopy, Download, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildAiPrompt } from "@/lib/import/aiPrompt";

/**
 * A way in for requests the template parsers cannot read: copy a prompt, give it and the document to an AI assistant,
 * and import the JSON it writes. Collapsed by default so it stays out of the way of the normal upload.
 */
export default function AiPromptPanel() {
  const prompt = useMemo(() => buildAiPrompt(), []);
  const [open, setOpen] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("Prompt copied.");
    } catch {
      toast.error("Copy was unavailable. Select the prompt text and copy it.");
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([prompt], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "sku-request-ai-prompt.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <details className="rounded-lg border" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground hover:text-foreground">
        <Sparkles className="h-4 w-4" />A request that will not import? Use an AI assistant
      </summary>
      <div className="space-y-3 border-t p-3 text-sm">
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Copy the prompt below.</li>
          <li>Paste it into your AI assistant and attach the SKU request document.</li>
          <li>Save the assistant&apos;s reply as a <code>.json</code> file (or paste it into a text file).</li>
          <li>Choose that file above. It is checked, and each request is flagged as AI-extracted for review.</li>
        </ol>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={copy}><ClipboardCopy className="mr-2 h-4 w-4" />Copy prompt</Button>
          <Button type="button" size="sm" variant="ghost" onClick={download}><Download className="mr-2 h-4 w-4" />Download</Button>
        </div>
        <textarea readOnly aria-label="AI prompt" value={prompt} className="h-40 w-full resize-y rounded-md border bg-muted/30 p-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <p className="text-xs text-muted-foreground">Check anything the assistant marks as unsure. Nothing from the document is changed or sent anywhere by this tool.</p>
      </div>
    </details>
  );
}
