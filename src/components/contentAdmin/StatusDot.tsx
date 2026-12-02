export const STATUS_LABEL: Record<string, string> = { STAGED: "Needs review", ACCEPTED: "Accepted", REJECTED: "Rejected" };
const STATUS_DOT: Record<string, string> = { STAGED: "bg-amber-500", ACCEPTED: "bg-emerald-500", REJECTED: "bg-zinc-400" };

/** A review status as a coloured dot and text; quieter than a filled pill. */
export default function StatusDot({ status }: { status: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
      <span aria-hidden className={`h-2 w-2 rounded-full ${STATUS_DOT[status] ?? "bg-zinc-400"}`} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
