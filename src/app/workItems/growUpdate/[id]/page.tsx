import { notFound } from "next/navigation";
import prisma from "../../../../../lib/prisma";
import { growUpdateInclude, serializeGrowUpdate } from "@/lib/grow/growUpdateData";
import GrowEditor from "@/components/grow/GrowEditor";

export const dynamic = "force-dynamic";

export default async function GrowUpdateEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const growUpdateId = Number(id);
  if (!Number.isInteger(growUpdateId) || growUpdateId <= 0) notFound();

  const growUpdate = await prisma.growUpdate.findUnique({
    where: { id: growUpdateId },
    include: growUpdateInclude,
  });
  if (!growUpdate) notFound();

  return (
    <GrowEditor
      initial={serializeGrowUpdate(growUpdate)}
      requestId={growUpdate.workRequestId}
    />
  );
}
