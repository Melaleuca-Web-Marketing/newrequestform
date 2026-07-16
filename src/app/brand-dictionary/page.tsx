"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";

type BrandTerm = {
  id: number;
  term: string;
  createdAt: string;
  createdBy: string | null;
};

export default function BrandDictionaryPage() {
  const { profile } = useUserProfilePreferences();
  const [terms, setTerms] = useState<BrandTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [newTerm, setNewTerm] = useState("");
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/qa/brand-terms")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: BrandTerm[]) => {
        if (!cancelled) setTerms(Array.isArray(data) ? data : []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? terms.filter((t) => t.term.toLowerCase().includes(q)) : terms;
  }, [terms, search]);

  async function addTerm(e: React.FormEvent) {
    e.preventDefault();
    const term = newTerm.trim();
    if (!term || adding) return;
    setAdding(true);
    try {
      const res = await fetch("/api/qa/brand-terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term, createdBy: profile.name || profile.email || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Failed (HTTP ${res.status})`);
      setTerms((prev) =>
        [...prev, json as BrandTerm].sort((a, b) => a.term.localeCompare(b.term))
      );
      setNewTerm("");
      toast.success(`Added "${json.term}".`);
    } catch (err) {
      toast.error((err as Error)?.message || "Could not add the term.");
    } finally {
      setAdding(false);
    }
  }

  async function removeTerm(t: BrandTerm) {
    setRemovingId(t.id);
    try {
      const res = await fetch(`/api/qa/brand-terms/${t.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Failed (HTTP ${res.status})`);
      setTerms((prev) => prev.filter((x) => x.id !== t.id));
      toast.success(`Removed "${t.term}".`);
    } catch (err) {
      toast.error((err as Error)?.message || "Could not remove the term.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 lg:py-8">
      <div className="mb-5">
        <h1 className="text-2xl font-bold">Brand Dictionary</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Words here are treated as correctly spelled by the SKU Request QA spell
          check. Add product names, ingredients, and brand terms so they aren&apos;t
          flagged. Changes take effect immediately.
        </p>
      </div>

      <form onSubmit={addTerm} className="mb-4 flex items-center gap-2">
        <Input
          value={newTerm}
          onChange={(e) => setNewTerm(e.target.value)}
          placeholder="Add a term, e.g. Astaxanthin"
          className="text-sm"
        />
        <Button type="submit" disabled={adding || !newTerm.trim()} className="shrink-0 gap-1.5">
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add
        </Button>
      </form>

      <div className="relative mb-3">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search terms…"
          className="pl-8 text-sm"
        />
      </div>

      <p className="mb-2 text-xs text-muted-foreground">
        {loading
          ? "Loading…"
          : `${filtered.length} term${filtered.length === 1 ? "" : "s"}${
              search ? ` matching "${search}"` : ""
            }`}
      </p>

      {loading ? (
        <div className="flex items-center justify-center rounded-md border border-dashed p-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          {terms.length === 0 ? "No terms yet. Add the first one above." : "No terms match your search."}
        </div>
      ) : (
        <ul className="divide-y rounded-md border">
          {filtered.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0 truncate text-sm font-medium">{t.term}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ${t.term}`}
                disabled={removingId === t.id}
                onClick={() => removeTerm(t)}
                className="shrink-0 text-muted-foreground hover:text-destructive"
              >
                {removingId === t.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
