import { notFound } from "next/navigation";
import prisma from "../../../../../lib/prisma";
import {
  growUpdateInclude,
  missingBannerCreateData,
  serializeGrowUpdate,
} from "@/lib/grow/growUpdateData";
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

  let growUpdate = await prisma.growUpdate.findUnique({
    where: { id: growUpdateId },
    include: growUpdateInclude,
  });
  if (!growUpdate) notFound();

  const missingBanners = missingBannerCreateData(growUpdate.banners.map((banner) => banner.slotKey));
  if (missingBanners.length > 0) {
    growUpdate = await prisma.growUpdate.update({
      where: { id: growUpdateId },
      data: { banners: { create: missingBanners } },
      include: growUpdateInclude,
    });
  }

  return (
    <GrowEditor
      initial={serializeGrowUpdate(growUpdate)}
      requestId={growUpdate.workRequestId}
    />
  );
}
