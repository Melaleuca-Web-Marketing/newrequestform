import type { WorkItemTypeId } from "@/lib/userPreferences";
import type { WorkRequestChannel } from "@/lib/workRequestMetadata";

export type WorkItemRequestTypeDefinition = {
  id: WorkItemTypeId;
  label: string;
  channel: WorkRequestChannel;
  href: (requestId: string) => string;
};

export const WORK_ITEM_REQUEST_TYPES: WorkItemRequestTypeDefinition[] = [
  {
    id: "open-stock-sku",
    label: "SKU Request",
    channel: "Product Store",
    href: (id) => `/workItems/openStock/new?requestId=${id}`,
  },
  {
    id: "pdp-request",
    label: "Detail Page Request",
    channel: "Product Store",
    href: (id) => `/workItems/pdpRequest/new?requestId=${id}`,
  },
  {
    id: "coupon-promo",
    label: "Coupon",
    channel: "Product Store",
    href: (id) => `/workItems/coupon/new?requestId=${id}`,
  },
  {
    id: "upload-promo",
    label: "Incrementals",
    channel: "Product Store",
    href: (id) => `/workItems/uploadPromo/new?requestId=${id}`,
  },
  {
    id: "email",
    label: "Email Request Form",
    channel: "Communications",
    href: (id) => `/workItems/emailRequest/new?requestId=${id}`,
  },
  {
    id: "sms",
    label: "SMS / Push Campaign",
    channel: "Communications",
    href: (id) => `/workItems/smsNotification/new?requestId=${id}`,
  },
  {
    id: "whatsapp",
    label: "MX WhatsApp Request Form",
    channel: "Communications",
    href: (id) => `/workItems/whatsappRequest/new?requestId=${id}`,
  },
  {
    id: "general-web",
    label: "General Web",
    channel: "Business Center",
    href: (id) => `/workItems/generalWeb/new?requestId=${id}`,
  },
  {
    id: "grow",
    label: "GROW Update",
    channel: "Grow",
    href: (id) => `/workItems/growUpdate/new?requestId=${id}`,
  },
];

export const WORK_ITEM_REQUEST_TYPE_BY_ID = new Map(
  WORK_ITEM_REQUEST_TYPES.map((type) => [type.id, type])
);

export const WORK_ITEM_REQUEST_CATEGORIES: {
  label: string;
  itemIds: WorkItemTypeId[];
}[] = [
  {
    label: "Product Store",
    itemIds: ["open-stock-sku", "pdp-request", "coupon-promo", "upload-promo"],
  },
  {
    label: "Communications",
    itemIds: ["email", "sms", "whatsapp"],
  },
  {
    label: "GROW",
    itemIds: ["grow"],
  },
  {
    label: "General Web",
    itemIds: ["general-web"],
  },
];

export function getWorkItemRequestType(id: string | null | undefined) {
  if (!id) return null;
  return WORK_ITEM_REQUEST_TYPE_BY_ID.get(id as WorkItemTypeId) ?? null;
}
