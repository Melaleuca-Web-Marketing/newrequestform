import { NextResponse } from "next/server";
import { Agent } from "undici";
import { z } from "zod";
import prisma from "../../../../../lib/prisma";
import { canAccessWorkRequest } from "@/lib/workRequestAccess";
import { getCurrentRequestAccess } from "@/lib/workRequestAccess.server";
import type {
  QaSkuSetupCountrySummary,
  QaSkuSetupPricingRow,
  QaSkuSetupResult,
  QaSkuSetupWebAvailabilityRow,
  QaSkuSetupPointsRow,
} from "@/lib/qa/types";

export const runtime = "nodejs";

const PRODUCT_API_BASE_URL = (
  process.env.PRODUCT_API_BASE_URL ?? "https://apincde.melaleuca.net/ProductService.API"
).replace(/\/$/, "");
const PRODUCT_API_SOFTWARE_SYSTEM =
  process.env.PRODUCT_API_SOFTWARE_SYSTEM ?? "NorthAmerica";
const PRODUCT_API_USER_ID = process.env.PRODUCT_API_USER_ID ?? "";
const PRODUCT_API_ALLOW_INSECURE_TLS =
  process.env.PRODUCT_API_ALLOW_INSECURE_TLS === "true" ||
  process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0";
const productApiDispatcher = PRODUCT_API_ALLOW_INSECURE_TLS
  ? new Agent({ connect: { rejectUnauthorized: false } })
  : undefined;

const CULTURE_COUNTRIES: Record<string, { country: string; label: string }> = {
  enUS: { country: "UnitedStates", label: "United States" },
  enCA: { country: "Canada", label: "Canada" },
  esMX: { country: "Mexico", label: "Mexico" },
};

const Body = z.object({
  sku: z.string().trim().min(1).max(40),
  cultures: z.array(z.string()).max(10).optional().default([]),
  workRequestId: z.number().int().positive(),
});

type UpstreamDatedRow = {
  country?: string | null;
  startDate?: string | null;
  endDate?: string | null;
};

type UpstreamWebAvailabilityRow = UpstreamDatedRow & {
  warehouse?: string | null;
  salesChannel?: string | null;
  available?: boolean | null;
};

type UpstreamPricingRow = UpstreamDatedRow & {
  priceType?: string | null;
  price?: number | null;
};

type UpstreamPointsRow = UpstreamDatedRow & {
  productPointsType?: string | null;
  value?: number | null;
};

type UpstreamSkuItem = {
  sku?: string | null;
  productInformation?: {
    channelAvailability?: UpstreamWebAvailabilityRow[] | null;
    pricing?: UpstreamPricingRow[] | null;
    productPoints?: UpstreamPointsRow[] | null;
  } | null;
};

function dateOnly(value: Date | string | null | undefined) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value.slice(0, 10);
}

function normalizeRows<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function matchesCountry(rowCountry: string | null | undefined, country: string) {
  return !rowCountry || rowCountry.toLowerCase() === country.toLowerCase();
}

async function fetchCountrySku(sku: string, country: string): Promise<UpstreamSkuItem | null> {
  const params = new URLSearchParams();
  params.append("skus", sku);
  params.set("country", country);

  const headers: Record<string, string> = {
    accept: "text/plain",
    SoftwareSystem: PRODUCT_API_SOFTWARE_SYSTEM,
    CorrelationId: `newrequestform-skuqa-${crypto.randomUUID()}`,
  };
  if (PRODUCT_API_USER_ID) headers.UserId = PRODUCT_API_USER_ID;

  let response: Response;
  try {
    response = await fetch(
      `${PRODUCT_API_BASE_URL}/v1/Products/GlobalProductInformation?${params.toString()}`,
      {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
        dispatcher: productApiDispatcher,
      } as RequestInit & { dispatcher?: Agent }
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown fetch error";
    throw new Error(
      `ProductService request failed before response: ${detail}. Check PRODUCT_API_BASE_URL, VPN/network access, and internal TLS settings.`
    );
  }

  if (!response.ok) {
    throw new Error(`ProductService returned ${response.status}`);
  }

  const json = (await response.json()) as unknown;
  if (!Array.isArray(json)) return null;
  return (
    (json as UpstreamSkuItem[]).find(
      (item) => item.sku?.trim().toLowerCase() === sku.trim().toLowerCase()
    ) ?? null
  );
}

function summarizeCountry(
  culture: string,
  country: string,
  label: string,
  item: UpstreamSkuItem | null
): QaSkuSetupCountrySummary {
  const info = item?.productInformation;
  const channelAvailability = normalizeRows(info?.channelAvailability)
    .filter((row) => matchesCountry(row.country, country))
    .map<QaSkuSetupWebAvailabilityRow>((row) => ({
      salesChannel: row.salesChannel ?? null,
      warehouse: row.warehouse ?? null,
      available: row.available ?? null,
      startDate: dateOnly(row.startDate),
      endDate: dateOnly(row.endDate),
    }));
  const pricing = normalizeRows(info?.pricing)
    .filter((row) => matchesCountry(row.country, country))
    .map<QaSkuSetupPricingRow>((row) => ({
      priceType: row.priceType ?? null,
      price: typeof row.price === "number" ? row.price : null,
      startDate: dateOnly(row.startDate),
      endDate: dateOnly(row.endDate),
    }));
  const productPoints = normalizeRows(info?.productPoints)
    .filter((row) => matchesCountry(row.country, country))
    .map<QaSkuSetupPointsRow>((row) => ({
      productPointsType: row.productPointsType ?? null,
      value: typeof row.value === "number" ? row.value : null,
      startDate: dateOnly(row.startDate),
      endDate: dateOnly(row.endDate),
    }));

  return {
    culture,
    country,
    label,
    found: Boolean(item),
    webChannelAvailability: channelAvailability,
    pricing,
    productPoints,
  };
}

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const currentAccess = await getCurrentRequestAccess();
  const workRequest = await prisma.workRequest.findUnique({
    where: { id: parsed.data.workRequestId },
  });

  if (
    !workRequest ||
    !canAccessWorkRequest(
      workRequest,
      currentAccess.email,
      currentAccess.canViewAllRequests
    )
  ) {
    return NextResponse.json({ error: "Work request not found" }, { status: 404 });
  }

  const requestedCultures = parsed.data.cultures.length
    ? parsed.data.cultures
    : ["enUS"];
  const marketTargets = Array.from(new Set(requestedCultures)).flatMap((culture) => {
    const target = CULTURE_COUNTRIES[culture];
    return target ? [{ culture, ...target }] : [];
  });

  if (!marketTargets.length) {
    return NextResponse.json(
      {
        sku: parsed.data.sku,
        goLiveDate: dateOnly(workRequest.dueDate),
        countries: [],
      } satisfies QaSkuSetupResult,
      { status: 200 }
    );
  }

  const settled = await Promise.allSettled(
    marketTargets.map(async (target) => ({
      target,
      item: await fetchCountrySku(parsed.data.sku, target.country),
    }))
  );

  const countries = settled.map((result, index): QaSkuSetupCountrySummary => {
    const target = marketTargets[index];
    if (result.status === "rejected") {
      return {
        culture: target.culture,
        country: target.country,
        label: target.label,
        found: false,
        error: result.reason instanceof Error ? result.reason.message : "Unable to query ProductService",
        webChannelAvailability: [],
        pricing: [],
        productPoints: [],
      };
    }
    return summarizeCountry(
      result.value.target.culture,
      result.value.target.country,
      result.value.target.label,
      result.value.item
    );
  });

  return NextResponse.json(
    {
      sku: parsed.data.sku,
      goLiveDate: dateOnly(workRequest.dueDate),
      countries,
    } satisfies QaSkuSetupResult,
    { status: 200 }
  );
}
