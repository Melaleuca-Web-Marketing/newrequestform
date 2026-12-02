"use client";
import RequestSprintControl from "@/components/contentAdmin/RequestSprintControl";
import { formatSprintMonth, resolveSprintMonth } from "@/lib/contentAdmin/sprints";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import type {
  RequestLifecycleStatus,
  WorkItemLifecycleStatus,
  WorkRequest,
  WorkRequestContact,
  WorkRequestSubmissionStatus,
} from "@prisma/client";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Plus,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  CircleDot,
  Package,
  Tag,
  TrendingUp,
  Mail,
  MessageSquare,
  Upload,
  Info,
  FileSpreadsheet,
  Download,
  Send,
  AlertCircle,
  Clock3,
  ExternalLink,
  Eye,
  History,
  Dot,
  X,
  Trash2,
  Globe2,
  LayoutTemplate,
  Paperclip,
  Maximize2,
  RefreshCw,
  Copy,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dateUtils";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import RichTextEditor from "@/components/ui/rich-text-editor";
import { FlagLabel } from "@/components/ui/flag-label";
import { MARKET_LABELS, CULTURE_LABELS, type CultureCode } from "@/lib/cultures";
import { getMarketFlag, getWorkRequestCountryFlag } from "@/lib/flags";
import {
  COMMUNICATION_MARKETS,
  MarketLanguageSelector,
  MarketLanguageSummary,
} from "@/components/communications/MarketLanguageSelector";
import {
  getDepartmentLabel,
  getVisibleWorkItemTypeIds,
  type WorkItemTypeId,
} from "@/lib/userPreferences";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";
import { sanitizeRichTextHtml } from "@/lib/richText";
import { formatWorkRequestContacts } from "@/lib/workRequestAccess";
import {
  getOpenStockAutoLifecycleStatus,
  REQUEST_LIFECYCLE_LABELS,
  REQUEST_LIFECYCLE_STATUSES,
  REQUEST_LIFECYCLE_STYLES,
  WORK_ITEM_LIFECYCLE_LABELS,
  WORK_ITEM_LIFECYCLE_STATUSES,
  WORK_ITEM_LIFECYCLE_STYLES,
} from "@/lib/statusLifecycle";
import {
  DEFAULT_WORK_REQUEST_DEPARTMENT,
  getWorkRequestCountryOptions,
  getWorkRequestDepartmentOptions,
  WORK_REQUEST_CHANNELS,
} from "@/lib/workRequestMetadata";
import { WORK_ITEM_REQUEST_CATEGORIES } from "@/lib/workItemRequestTypes";
import {
  CUSTOM_EMAIL_SEND_FROM,
  EMAIL_SEND_FROM_OPTIONS,
  getEmailSendFromSelection,
} from "@/lib/emailRequestOptions";
import { getUpdateApprovalWarning } from "@/lib/workRequestUpdatePolicy";

// ── Request type registry ─────────────────────────────────────────

type RequestType = {
  id: WorkItemTypeId;
  label: string;
  shortLabel: string;
  description: string;
  plainDescription: string;
  icon: LucideIcon;
  href: (requestId: string) => string;
  available: boolean;
};

const REQUEST_TYPES: RequestType[] = [
  {
    id: "open-stock-sku",
    label: "SKU Request",
    shortLabel: "SKU Request",
    description: "Add new SKUs to the product catalog across any market or culture.",
    plainDescription:
      "Use this when you need to add a new product to the website — including its name, description, pricing, and any promotional details for each market.",
    icon: Package,
    href: (id) => `/workItems/openStock/new?requestId=${id}`,
    available: true,
  },
  {
    id: "pdp-request",
    label: "Detail Page Request",
    shortLabel: "Detail Page",
    description: "Enhanced detail page brief, references, and supporting files.",
    plainDescription:
      "Use this when a SKU needs an enhanced About This Product section with design direction, references, images, styling, or supporting documents.",
    icon: LayoutTemplate,
    href: (id) => `/workItems/pdpRequest/new?requestId=${id}`,
    available: true,
  },
  {
    id: "coupon-promo",
    label: "Coupon / Promo",
    shortLabel: "Coupon / Promo",
    description: "Store the promo team's coupon or discount workbook.",
    plainDescription:
      "Use this when the promo team provides a coupon or discount workbook that should be stored and versioned without parsing rows into the dashboard.",
    icon: Tag,
    href: (id) => `/workItems/coupon/new?requestId=${id}`,
    available: true,
  },
  {
    id: "upload-promo",
    label: "Upload Incremental Promo",
    shortLabel: "Upload Promo",
    description: "Store the promo team's source workbook for setup.",
    plainDescription:
      "Use this when the promo team provides an Excel workbook that should be stored and versioned without parsing rows into the dashboard.",
    icon: Upload,
    href: (id) => `/workItems/uploadPromo/new?requestId=${id}`,
    available: true,
  },
  {
    id: "email",
    label: "Email Request Form",
    shortLabel: "Email",
    description: "Email creation, templates, send requests, or targeted list details.",
    plainDescription:
      "Use this when you need the team to create or send a marketing email - including subject line, body copy, send date, list details, and assets.",
    icon: Mail,
    href: (id) => `/workItems/emailRequest/new?requestId=${id}`,
    available: true,
  },
  {
    id: "sms",
    label: "SMS / Push Campaign",
    shortLabel: "SMS / Push",
    description: "SMS and push copy, send date, audience, and links.",
    plainDescription:
      "Use this when you need the team to plan an SMS or push campaign - including campaign name, channel copy, send date, send list, markets, and languages.",
    icon: MessageSquare,
    href: (id) => `/workItems/smsNotification/new?requestId=${id}`,
    available: true,
  },
  {
    id: "whatsapp",
    label: "MX WhatsApp Request Form",
    shortLabel: "WhatsApp",
    description: "WhatsApp message copy, send date, audience, image instructions, and CTA details for Mexico.",
    plainDescription:
      "Use this when Mexico needs a WhatsApp communications request - including message name, body copy, send date, send list, image instructions, CTA, and accepted keywords.",
    icon: MessageSquare,
    href: (id) => `/workItems/whatsappRequest/new?requestId=${id}`,
    available: true,
  },
  {
    id: "general-web",
    label: "General Web Request",
    shortLabel: "General Web",
    description: "Flexible web request with details, image references, and attachments.",
    plainDescription:
      "Use this when your request does not fit another work item type and needs supporting details, screenshots, image paths, or documents.",
    icon: Globe2,
    href: (id) => `/workItems/generalWeb/new?requestId=${id}`,
    available: true,
  },
  {
    id: "grow",
    label: "GROW Update",
    shortLabel: "GROW",
    description: "Monthly banner content for the GROW Home Page and Update Center.",
    plainDescription:
      "Use this to update the GROW hero carousel, monthly incentive cards, and Update Center promos, with a live preview of each banner.",
    icon: TrendingUp,
    href: (id) => `/workItems/growUpdate/new?requestId=${id}`,
    available: true,
  },
];

// ── Remote data types ─────────────────────────────────────────────

type CouponData = {
  id: number;
  couponCode: string;
  createdAt: string;
  cultures: { cultureCode: string; name: string; shortDescription?: string | null }[];
  markets: { market: string; savings?: string | null; currency?: string | null }[];
};

type PromoUpload = {
  id: number;
  kind: string;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
};

type EmailRequestData = {
  id: number;
  emailName: string;
  sendDate?: string | null;
  requestorName?: string | null;
  subject: string;
  preheader?: string | null;
  bodyCopy?: string | null;
  deptBilled?: string | null;
  sendList?: string | null;
  sendFrom?: string | null;
  sendBasedOnCustomerPreferences: boolean;
  markets: { market: string }[];
  cultures: { cultureCode: string }[];
  assets: { id: number; imagePath?: string | null; linkTo?: string | null; orderIndex: number }[];
  sendListAttachments: {
    id: number;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
  }[];
};

type SmsNotificationData = {
  id: number;
  campaignName: string;
  deliveryMethod?: "SMS" | "PUSH" | "PUSH_SMS_FALLBACK" | "SMS_AND_PUSH" | string;
  sendDate?: string | null;
  requestorName?: string | null;
  sendList?: string | null;
  smsNeeded?: string | null;
  title?: string | null;
  subtitle?: string | null;
  bodyCopy: string;
  ctaLink?: string | null;
  pushTitle?: string | null;
  pushSubtitle?: string | null;
  pushBodyCopy?: string | null;
  pushCtaLink?: string | null;
  markets: { market: string }[];
  cultures: { cultureCode: string }[];
  messageVariants: {
    id: number;
    market: string;
    title?: string | null;
    subtitle?: string | null;
    bodyCopy: string;
    ctaLink?: string | null;
    pushTitle?: string | null;
    pushSubtitle?: string | null;
    pushBodyCopy?: string | null;
    pushCtaLink?: string | null;
  }[];
  sendListAttachments: {
    id: number;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
  }[];
};

type WhatsappRequestData = {
  id: number;
  sendDate?: string | null;
  requestorName?: string | null;
  messageTitle?: string | null;
  messageName: string;
  country?: string | null;
  language?: string | null;
  departmentBilled?: string | null;
  sendList?: string | null;
  attributes?: string | null;
  bodyCopy: string;
  autoReplyMessage?: string | null;
  imageHeadline?: string | null;
  imageInstructions?: string | null;
  imagePath?: string | null;
  cta?: string | null;
  linkTo?: string | null;
  acceptedKeywords?: string | null;
  internalNotes?: string | null;
  markets: { market: string }[];
  cultures: { cultureCode: string }[];
  sendListAttachments: {
    id: number;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
  }[];
};

type GeneralWebRequestAttachmentData = {
  id: number;
  generalWebRequestId: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
};

type GeneralWebRequestData = {
  id: number;
  workRequestId: number;
  title: string;
  detailsHtml?: string | null;
  imagePaths?: string | null;
  createdAt: string;
  updatedAt: string;
  attachments: GeneralWebRequestAttachmentData[];
};

type PdpRequestAttachmentData = {
  id: number;
  pdpRequestId: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
};

type PdpRequestData = {
  id: number;
  workRequestId: number;
  title: string;
  sku?: string | null;
  productName?: string | null;
  requestType?: string | null;
  markets?: string | null;
  cultures?: string | null;
  existingPdpUrl?: string | null;
  referenceUrl?: string | null;
  designLink?: string | null;
  useSameAsUs: boolean;
  pageSectionsHtml?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  attachments: PdpRequestAttachmentData[];
};

export type WorkRequestDetailData = Omit<
  WorkRequest,
  | "createdAt"
  | "updatedAt"
  | "dueDate"
  | "draftSubmittedAt"
  | "submittedAt"
  | "adoStateUpdatedAt"
  | "requestStatusChangedAt"
> & {
  createdAt: string;
  updatedAt: string;
  dueDate: string | null;
  draftSubmittedAt: string | null;
  submittedAt: string | null;
  adoStateUpdatedAt: string | null;
  requestStatusChangedAt: string | null;
  contacts: Array<Omit<WorkRequestContact, "createdAt"> & { createdAt: string }>;
};

type SubmissionReadiness = {
  isReady: boolean;
  errors: string[];
  itemCounts: {
    openStock: number;
    coupons: number;
    promoUploads: number;
    emailRequests: number;
    smsNotifications: number;
    whatsappRequests: number;
    generalWebRequests: number;
    pdpRequests: number;
    growUpdates: number;
    total: number;
  };
};

type ActivityData = {
  id: number;
  workRequestId: number;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  title: string;
  description: string | null;
  metadataJson: string | null;
};

type WorkItemStatusData = {
  id: number;
  workRequestId: number;
  entityType: string;
  entityId: string;
  status: WorkItemLifecycleStatus;
  statusReason: string | null;
  statusChangedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type ActivityFilterId = "all" | "request" | "work-items" | "ado" | "versions";

type RevisionSyncSummary = {
  pendingCount: number;
  failedCount: number;
  latestSyncedAt: string | null;
};

type AdoRelatedItem = {
  id: string;
  url: string | null;
  workItemType: string | null;
  title: string | null;
  state: string | null;
  assignedTo: string | null;
  parentId: string | null;
  relationType: string | null;
  depth: number;
  children: AdoRelatedItem[];
};

type AdoRelatedItemsResult = {
  parentId: string;
  parentUrl: string | null;
  items: AdoRelatedItem[];
  flatItems: AdoRelatedItem[];
  fetchedAt: string;
  powerAutomateRunId: string | null;
  rawWarning: string | null;
};

type RevisionEntityType =
  | "open-stock-sku"
  | "coupon-promo"
  | "coupon-promo-workbook"
  | "upload-promo"
  | "email-campaign"
  | "sms-notification"
  | "whatsapp-request"
  | "general-web-request"
  | "pdp-request";

type ConfirmLateUpdate = () => Promise<boolean>;

type WorkItemRevisionData = {
  id: number;
  entityType: RevisionEntityType;
  entityId: string;
  version: number;
  changeReason: string | null;
  createdAt: string;
  createdByName: string | null;
  createdByEmail: string | null;
  snapshot: unknown;
  syncStatus: string | null;
  syncedAt: string | null;
};

type DiffRow = {
  path: string;
  before: string;
  after: string;
  type: "added" | "removed" | "changed";
};

type GrowUpdateApiSummary = {
  id: number;
  createdAt: string;
  updatedAt: string;
  banners?: Array<{
    content?: Record<string, unknown>;
  }>;
};

export type GrowUpdateSummary = {
  id: number;
  createdAt: string;
  updatedAt: string;
  bannerCount: number;
  filledCount: number;
};

type OpenStockVersionCultureForm = {
  culture: string;
  productName: string;
  shortDescription: string;
  longDescription: string;
  savingsAmount: string;
  onSaleDate: string;
  offSaleDate: string;
  unitOfMeasureTitle: string;
  unitOfMeasureValue: string;
};

type OpenStockVersionForm = {
  sku: string;
  notes: string;
  stamp: string;
  offSaleMessage: string;
  isPdpRequested: boolean;
  pdpWorkRequest: string;
  recommendedProducts: string;
  accessories: string;
  categorySuggestions: string;
  dietaryNeedFacets: string;
  imageSkusUS: string;
  imageHeroPathUS: string;
  imageGlamourPathsUS: string;
  imageSkusCA: string;
  imageHeroPathCA: string;
  imageGlamourPathsCA: string;
  labelInfoUS: string;
  labelPackagingPathUS: string;
  labelPackagingPathCA: string;
  content: OpenStockVersionCultureForm[];
  changeReason: string;
};

const OPEN_STOCK_CULTURE_OPTIONS = [
  "enUS",
  "esUS",
  "enCA",
  "frCA",
  "esMX",
  "enGB",
  "enIE",
  "nlNL",
  "deDE",
  "plPL",
  "ltLT",
];

export type WorkRequestPageInitialData = {
  request: WorkRequestDetailData;
  skus: OpenStockDTO[];
  coupons: CouponData[];
  promoUploads: PromoUpload[];
  generalWebRequests: GeneralWebRequestData[];
  pdpRequests: PdpRequestData[];
  growUpdates: GrowUpdateSummary[];
  emailRequest: EmailRequestData | null;
  smsNotification: SmsNotificationData | null;
  whatsappRequest: WhatsappRequestData | null;
  submissionReadiness: SubmissionReadiness;
  displaySubmissionStatus: WorkRequestSubmissionStatus;
  canManageStatuses: boolean;
  workItemStatuses: WorkItemStatusData[];
  activities: ActivityData[];
  revisionSyncSummary: RevisionSyncSummary;
  adoRelatedItems: AdoRelatedItemsResult | null;
  updateApprovalWarningDays: number;
};

const SUBMISSION_STATUS_LABELS: Record<WorkRequestSubmissionStatus, string> = {
  DRAFT: "Draft",
  READY_TO_SUBMIT: "Ready to submit",
  DRAFT_SUBMITTED: "Draft submitted",
  SUBMITTING: "Submitting",
  PENDING_AUTOMATION: "Pending automation",
  SUBMITTED: "Submitted",
  SUBMISSION_FAILED: "Submission failed",
  CANCELLED: "Cancelled",
};

const SUBMISSION_STATUS_INDICATOR_STYLES: Record<
  WorkRequestSubmissionStatus,
  { dot: string; text: string }
> = {
  DRAFT: { dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
  READY_TO_SUBMIT: { dot: "bg-primaryCol", text: "text-primaryCol" },
  DRAFT_SUBMITTED: { dot: "bg-blue-600", text: "text-blue-700" },
  SUBMITTING: { dot: "bg-amber-500", text: "text-amber-700" },
  PENDING_AUTOMATION: { dot: "bg-amber-500", text: "text-amber-700" },
  SUBMITTED: { dot: "bg-primaryCol", text: "text-primaryCol" },
  SUBMISSION_FAILED: { dot: "bg-destructive", text: "text-destructive" },
  CANCELLED: { dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
};

const ADO_STATE_STYLES: Record<string, { dot: string; text: string }> = {
  new: { dot: "bg-slate-400", text: "text-slate-700" },
  "more information": { dot: "bg-violet-500", text: "text-violet-700" },
  active: { dot: "bg-blue-500", text: "text-blue-700" },
  "estimation pending": { dot: "bg-amber-500", text: "text-amber-800" },
  "ready to iterate": { dot: "bg-cyan-500", text: "text-cyan-700" },
  "in progress": { dot: "bg-orange-500", text: "text-orange-700" },
  closed: { dot: "bg-primaryCol", text: "text-primaryCol" },
  removed: { dot: "bg-red-500", text: "text-red-700" },
};

// ── Page ──────────────────────────────────────────────────────────

export default function WorkRequestPageClient({
  initialData,
}: {
  initialData: WorkRequestPageInitialData;
}) {
  const router = useRouter();
  const id = String(initialData.request.id);
  const { profile } = useUserProfilePreferences();

  const [data, setData] = useState(initialData.request);
  const [skuData, setSkuData] = useState<OpenStockDTO[]>(initialData.skus);
  const [coupons, setCoupons] = useState<CouponData[]>(initialData.coupons);
  const [promoUploads, setPromoUploads] = useState<PromoUpload[]>(
    initialData.promoUploads
  );
  const [generalWebRequests, setGeneralWebRequests] = useState<GeneralWebRequestData[]>(
    initialData.generalWebRequests
  );
  const [pdpRequests, setPdpRequests] = useState<PdpRequestData[]>(initialData.pdpRequests);
  const [growUpdates, setGrowUpdates] = useState<GrowUpdateSummary[]>(initialData.growUpdates);
  const [emailRequest, setEmailRequest] = useState<EmailRequestData | null>(
    initialData.emailRequest
  );
  const [smsNotification, setSmsNotification] = useState<SmsNotificationData | null>(
    initialData.smsNotification
  );
  const [whatsappRequest, setWhatsappRequest] = useState<WhatsappRequestData | null>(
    initialData.whatsappRequest
  );
  const [submissionReadiness, setSubmissionReadiness] = useState(
    initialData.submissionReadiness
  );
  const [displaySubmissionStatus, setDisplaySubmissionStatus] = useState(
    initialData.displaySubmissionStatus
  );
  const [requestLifecycleStatus, setRequestLifecycleStatus] = useState(
    initialData.request.requestStatus
  );
  const [requestLifecycleReason, setRequestLifecycleReason] = useState(
    initialData.request.requestStatusReason
  );
  const [workItemStatuses, setWorkItemStatuses] = useState(
    initialData.workItemStatuses
  );
  const [activities, setActivities] = useState<ActivityData[]>(initialData.activities);
  const [revisionSyncSummary, setRevisionSyncSummary] = useState(
    initialData.revisionSyncSummary
  );
  const [draftSubmitting, setDraftSubmitting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncingRevisions, setSyncingRevisions] = useState(false);
  const [refreshingAdoStatus, setRefreshingAdoStatus] = useState(false);
  const [refreshingAdoRelatedItems, setRefreshingAdoRelatedItems] = useState(false);
  const [adoRelatedItems, setAdoRelatedItems] = useState<AdoRelatedItemsResult | null>(
    initialData.adoRelatedItems
  );
  const [adoRelatedItemsError, setAdoRelatedItemsError] = useState<string | null>(null);
  const [lateUpdateWarning, setLateUpdateWarning] = useState<{
    open: boolean;
    daysUntilDue: number;
    dueDate: Date;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const [editingRequestDetails, setEditingRequestDetails] = useState(false);
  const [requestDetailsExpanded, setRequestDetailsExpanded] = useState(false);
  const [leftRailOpen, setLeftRailOpen] = useState<boolean | null>(null);
  const [rightRailOpen, setRightRailOpen] = useState<boolean | null>(null);
  const [savingRequestDetails, setSavingRequestDetails] = useState(false);
  const [requestDetailsForm, setRequestDetailsForm] = useState({
    title: initialData.request.title ?? "",
    requesterName: initialData.request.requesterName ?? "",
    requesterEmail: initialData.request.requesterEmail ?? "",
    country: initialData.request.country ?? "",
    department: initialData.request.department || DEFAULT_WORK_REQUEST_DEPARTMENT,
    channel: initialData.request.channel ?? "",
    dueDate: initialData.request.dueDate ? initialData.request.dueDate.slice(0, 10) : "",
    notes: initialData.request.notes ?? "",
    customerContacts: formatWorkRequestContacts(initialData.request.contacts),
    changeReason: "",
  });

  const refetchActivities = useCallback(() => {
    fetch(`/api/workRequest/${id}/activities`)
      .then((response) => (response.ok ? response.json() : []))
      .then((nextActivities) => {
        if (Array.isArray(nextActivities)) {
          setActivities(nextActivities);
        }
      })
      .catch(() => undefined);
  }, [id]);

  const refetchWorkItems = useCallback(() => {
    if (!id) return;
    Promise.all([
      fetch(`/api/workRequest/${id}/openStock`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/coupons`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/promotions`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/generalWeb`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/pdpRequest`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/growUpdate`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/emailRequest`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/smsNotification`).then((r) => r.json()),
      fetch(`/api/workRequest/${id}/whatsappRequest`).then((r) => r.json()),
    ]).then(([skus, coups, promos, generalWeb, pdpItems, growItems, email, sms, whatsapp]) => {
      setSkuData(skus ?? []);
      setCoupons(Array.isArray(coups) ? coups : []);
      setPromoUploads(Array.isArray(promos) ? promos : []);
      setGeneralWebRequests(Array.isArray(generalWeb) ? generalWeb : []);
      setPdpRequests(Array.isArray(pdpItems) ? pdpItems : []);
      if (Array.isArray(growItems)) {
        setGrowUpdates(
          (growItems as GrowUpdateApiSummary[]).map((item) => ({
            id: item.id,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
            bannerCount: Array.isArray(item.banners) ? item.banners.length : 0,
            filledCount: Array.isArray(item.banners)
              ? item.banners.filter((banner) =>
                  Object.values(banner.content ?? {}).some(
                    (value) => typeof value === "string" && value.trim()
                  )
                ).length
              : 0,
          }))
        );
      }
      setEmailRequest(email ?? null);
      setSmsNotification(sms ?? null);
      setWhatsappRequest(whatsapp ?? null);
    });
  }, [id]);

  const refetchRevisionSyncSummary = useCallback(() => {
    fetch(`/api/workRequest/${id}/sync-revisions`)
      .then((response) => (response.ok ? response.json() : null))
      .then((summary) => {
        if (summary && typeof summary.pendingCount === "number") {
          setRevisionSyncSummary(summary as RevisionSyncSummary);
        }
      })
      .catch(() => undefined);
  }, [id]);

  const confirmLateUpdate = useCallback<ConfirmLateUpdate>(() => {
    const warning = getUpdateApprovalWarning(
      data.dueDate,
      initialData.updateApprovalWarningDays
    );

    if (!warning) return Promise.resolve(true);

    return new Promise<boolean>((resolve) => {
      setLateUpdateWarning({
        open: true,
        daysUntilDue: warning.daysUntilDue,
        dueDate: warning.dueDate,
        resolve,
      });
    });
  }, [data.dueDate, initialData.updateApprovalWarningDays]);

  function resolveLateUpdateWarning(confirmed: boolean) {
    setLateUpdateWarning((current) => {
      current?.resolve(confirmed);
      return null;
    });
  }

  const handleWorkItemUpdated = useCallback(() => {
    refetchWorkItems();
    refetchActivities();
    refetchRevisionSyncSummary();
  }, [refetchActivities, refetchRevisionSyncSummary, refetchWorkItems]);

  const couponWorkbookUploads = promoUploads.filter((upload) => upload.kind === "COUPON_PROMO");
  const incrementalPromoUploads = promoUploads.filter((upload) => upload.kind === "INCREMENTAL_PROMO");
  const hasItems =
    (skuData?.length ?? 0) > 0 ||
    coupons.length > 0 ||
    couponWorkbookUploads.length > 0 ||
    incrementalPromoUploads.length > 0 ||
    generalWebRequests.length > 0 ||
    pdpRequests.length > 0 ||
    growUpdates.length > 0 ||
    emailRequest !== null ||
    smsNotification !== null ||
    whatsappRequest !== null;
  const visibleWorkItemTypeIds = getVisibleWorkItemTypeIds(profile.department);
  const departmentLabel = getDepartmentLabel(profile.department);
  const isHandoffState =
    displaySubmissionStatus === "SUBMITTED" ||
    displaySubmissionStatus === "PENDING_AUTOMATION";
  const adoUpdatesEnabled = displaySubmissionStatus === "SUBMITTED";
  const adoUpdateNeeded = adoUpdatesEnabled && revisionSyncSummary.pendingCount > 0;
  const requestCountryOptions = getWorkRequestCountryOptions(
    requestDetailsForm.country
  );
  const requestDepartmentOptions = getWorkRequestDepartmentOptions(
    requestDetailsForm.department
  );
  const canManageStatuses = initialData.canManageStatuses;
  const leftRailClassName = cn(
    "min-h-[calc(100vh-4rem)] min-w-0 shrink-0 self-stretch overflow-hidden border-r bg-muted/30",
    leftRailOpen === null
      ? "hidden xl:block xl:w-[280px] 2xl:w-[300px]"
      : leftRailOpen
        ? "block w-[min(280px,calc(100vw-6rem))] 2xl:w-[300px]"
        : "hidden"
  );
  const leftRailCollapsedClassName = cn(
    "min-h-[calc(100vh-4rem)] w-11 shrink-0",
    leftRailOpen === null ? "block xl:hidden" : leftRailOpen ? "hidden" : "block"
  );
  const rightRailClassName = cn(
    "min-h-[calc(100vh-4rem)] min-w-0 shrink-0 self-stretch overflow-hidden border-l bg-muted/30",
    rightRailOpen === null
      ? "hidden 2xl:block 2xl:w-[360px]"
      : rightRailOpen
        ? "block w-[min(340px,calc(100vw-6rem))] 2xl:w-[360px]"
        : "hidden"
  );
  const rightRailCollapsedClassName = cn(
    "min-h-[calc(100vh-4rem)] w-11 shrink-0",
    rightRailOpen === null ? "block 2xl:hidden" : rightRailOpen ? "hidden" : "block"
  );

  function toggleLeftRail() {
    setLeftRailOpen((current) => {
      if (current !== null) return !current;
      const defaultVisible =
        typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches;
      return !defaultVisible;
    });
  }

  function toggleRightRail() {
    setRightRailOpen((current) => {
      if (current !== null) return !current;
      const defaultVisible =
        typeof window !== "undefined" && window.matchMedia("(min-width: 1536px)").matches;
      return !defaultVisible;
    });
  }

  function getWorkItemStatusRecord(entityType: string, entityId: string | number) {
    return workItemStatuses.find(
      (item) => item.entityType === entityType && item.entityId === String(entityId)
    );
  }

  async function updateRequestLifecycleStatus(nextStatus: RequestLifecycleStatus, reason = "") {
    if (!canManageStatuses) return;
    if (nextStatus === requestLifecycleStatus) return;

    try {
      const response = await fetch(`/api/workRequest/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          reason,
          actorName: profile.name,
          actorEmail: profile.email,
        }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to update status.");
      }

      setRequestLifecycleStatus(result.requestStatus as RequestLifecycleStatus);
      setRequestLifecycleReason(result.requestStatusReason ?? null);
      setData((current) => ({
        ...current,
        requestStatus: result.requestStatus as RequestLifecycleStatus,
        requestStatusReason: result.requestStatusReason ?? null,
        requestStatusChangedAt: result.requestStatusChangedAt ?? null,
      }));
      refetchActivities();
      toast.success("Request status updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update status.");
    }
  }

  async function updateWorkItemLifecycleStatus({
    entityType,
    entityId,
    status,
    reason = "",
  }: {
    entityType: string;
    entityId: string | number;
    status: WorkItemLifecycleStatus;
    reason?: string;
  }) {
    if (!canManageStatuses) return;

    try {
      const response = await fetch(`/api/workRequest/${id}/workItemStatus`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType,
          entityId: String(entityId),
          status,
          reason,
          actorName: profile.name,
          actorEmail: profile.email,
        }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to update work item status.");
      }

      setWorkItemStatuses((current) => {
        const next = result as WorkItemStatusData;
        const found = current.some((item) => item.id === next.id);
        return found
          ? current.map((item) => (item.id === next.id ? next : item))
          : [next, ...current];
      });
      refetchActivities();
      toast.success("Work item status updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update work item status.");
    }
  }

  useEffect(() => {
    if (!requestDetailsExpanded) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setRequestDetailsExpanded(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [requestDetailsExpanded]);

  const removeGrowUpdateDraft = useCallback(async (growUpdateId: number) => {
    const confirmed = window.confirm(
      "Remove this GROW Update draft from the Work Request? This cannot be undone."
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`/api/workRequest/${id}/growUpdate/${growUpdateId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof result.error === "string" ? result.error : "Unable to remove GROW Update draft."
        );
      }

      setGrowUpdates((current) => current.filter((item) => item.id !== growUpdateId));
      setSubmissionReadiness((current) => {
        const nextGrowCount = Math.max(0, current.itemCounts.growUpdates - 1);
        const nextTotal = Math.max(0, current.itemCounts.total - 1);
        const errors = current.errors.filter(
          (error) => error !== "Add at least one work item before submitting."
        );
        if (nextTotal === 0) {
          errors.push("Add at least one work item before submitting.");
        }

        return {
          ...current,
          isReady: nextTotal > 0 && errors.length === 0,
          errors,
          itemCounts: {
            ...current.itemCounts,
            growUpdates: nextGrowCount,
            total: nextTotal,
          },
        };
      });
      setDisplaySubmissionStatus((current) =>
        current === "READY_TO_SUBMIT" && submissionReadiness.itemCounts.total <= 1
          ? "DRAFT"
          : current
      );
      refetchActivities();
      refetchRevisionSyncSummary();
      toast.success("GROW Update draft removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to remove GROW Update draft.");
    }
  }, [id, refetchActivities, refetchRevisionSyncSummary, submissionReadiness.itemCounts.total]);

  const submitDraftWorkRequest = useCallback(async () => {
    setDraftSubmitting(true);

    try {
      const response = await fetch(`/api/workRequest/${id}/submit-draft`, {
        method: "POST",
      });
      const result = await response.json();

      if (!response.ok) {
        const status =
          typeof result.status === "string"
            ? (result.status as WorkRequestSubmissionStatus)
            : "DRAFT";
        const error =
          typeof result.error === "string"
            ? result.error
            : "Unable to submit this draft for review.";

        if (result.readiness) {
          setSubmissionReadiness(result.readiness as SubmissionReadiness);
        }

        setData((current) => ({
          ...current,
          submissionStatus: status,
          submissionError: error,
          draftSubmittedAt: status === "DRAFT" ? null : current.draftSubmittedAt,
        }));
        setDisplaySubmissionStatus(status);
        refetchActivities();
        toast.error("Draft was not submitted.");
        return;
      }

      const draftRequest = result.workRequest as
        | Partial<WorkRequestDetailData>
        | undefined;
      const nextStatus =
        typeof result.status === "string"
          ? (result.status as WorkRequestSubmissionStatus)
          : "DRAFT_SUBMITTED";

      setData((current) => ({
        ...current,
        submissionStatus: nextStatus,
        draftSubmittedAt:
          typeof draftRequest?.draftSubmittedAt === "string"
            ? draftRequest.draftSubmittedAt
            : new Date().toISOString(),
        submissionError: null,
      }));
      setDisplaySubmissionStatus(nextStatus);
      refetchActivities();
      toast.success("Draft submitted for review.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to submit this draft for review.";
      setData((current) => ({
        ...current,
        submissionError: message,
      }));
      refetchActivities();
      toast.error("Draft was not submitted.");
    } finally {
      setDraftSubmitting(false);
    }
  }, [id, refetchActivities]);

  const submitWorkRequest = useCallback(async () => {
    setSubmitting(true);
    setDisplaySubmissionStatus("SUBMITTING");

    try {
      const response = await fetch(`/api/workRequest/${id}/submit`, {
        method: "POST",
      });
      const result = await response.json();

      if (!response.ok) {
        const status =
          typeof result.status === "string"
            ? (result.status as WorkRequestSubmissionStatus)
            : "SUBMISSION_FAILED";
        const error =
          typeof result.error === "string"
            ? result.error
            : "Unable to submit this work request.";

        if (result.readiness) {
          setSubmissionReadiness(result.readiness as SubmissionReadiness);
        }

        setData((current) => ({
          ...current,
          submissionStatus: status,
          submissionError: error,
        }));
        setDisplaySubmissionStatus(status);
        refetchActivities();
        toast.error("Work request was not submitted.");
        return;
      }

      const submittedRequest = result.workRequest as
        | Partial<WorkRequestDetailData>
        | undefined;
      const nextStatus =
        typeof result.status === "string"
          ? (result.status as WorkRequestSubmissionStatus)
          : "SUBMITTED";
      const submissionMessage =
        typeof result.message === "string" ? result.message : null;

      setData((current) => ({
        ...current,
        submissionStatus: nextStatus,
        submittedAt:
          typeof submittedRequest?.submittedAt === "string"
            ? submittedRequest.submittedAt
            : new Date().toISOString(),
        submissionError:
          nextStatus === "PENDING_AUTOMATION" ? submissionMessage : null,
        powerAutomateRunId: submittedRequest?.powerAutomateRunId ?? null,
        adoWorkRequestId: submittedRequest?.adoWorkRequestId ?? null,
        adoWorkRequestUrl: submittedRequest?.adoWorkRequestUrl ?? null,
        adoState: submittedRequest?.adoState ?? null,
        adoStateReason: submittedRequest?.adoStateReason ?? null,
        adoStateUpdatedAt: submittedRequest?.adoStateUpdatedAt ?? null,
        adoRequest: submittedRequest?.adoWorkRequestId ?? current.adoRequest,
        userStory: submittedRequest?.userStory ?? current.userStory,
      }));
      setDisplaySubmissionStatus(nextStatus);
      refetchActivities();
      if (nextStatus === "PENDING_AUTOMATION") {
        toast.info("Placeholder submission saved locally.");
      } else {
        toast.success("Work request submitted to Azure DevOps.");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to submit this work request.";
      setData((current) => ({
        ...current,
        submissionStatus: "SUBMISSION_FAILED",
        submissionError: message,
      }));
      setDisplaySubmissionStatus("SUBMISSION_FAILED");
      refetchActivities();
      toast.error("Work request was not submitted.");
    } finally {
      setSubmitting(false);
    }
  }, [id, refetchActivities]);

  const refreshAdoStatus = useCallback(async () => {
    setRefreshingAdoStatus(true);

    try {
      const response = await fetch(`/api/workRequest/${id}/ado-status`, {
        method: "POST",
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.error === "string" ? result.error : "Unable to refresh ADO status."
        );
      }

      const updatedRequest = result.workRequest as Partial<WorkRequestDetailData> | undefined;
      setData((current) => ({
        ...current,
        adoState: updatedRequest?.adoState ?? current.adoState,
        adoStateReason: updatedRequest?.adoStateReason ?? null,
        adoStateUpdatedAt:
          typeof updatedRequest?.adoStateUpdatedAt === "string"
            ? updatedRequest.adoStateUpdatedAt
            : new Date().toISOString(),
        adoWorkRequestUrl: updatedRequest?.adoWorkRequestUrl ?? current.adoWorkRequestUrl,
        powerAutomateRunId: updatedRequest?.powerAutomateRunId ?? current.powerAutomateRunId,
      }));
      refetchActivities();
      toast.success("ADO status refreshed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to refresh ADO status.");
    } finally {
      setRefreshingAdoStatus(false);
    }
  }, [id, refetchActivities]);

  const refreshAdoRelatedItems = useCallback(async (options: { silent?: boolean } = {}) => {
    setRefreshingAdoRelatedItems(true);
    setAdoRelatedItemsError(null);

    try {
      const query = options.silent ? "" : "?refresh=1";
      const response = await fetch(`/api/workRequest/${id}/ado-related-items${query}`);
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof result.error === "string" ? result.error : "Unable to refresh related ADO items."
        );
      }

      setAdoRelatedItems(result as AdoRelatedItemsResult);
      if (!options.silent) toast.success("Related ADO items refreshed.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to refresh related ADO items.";
      setAdoRelatedItemsError(message);
      if (!options.silent) toast.error(message);
    } finally {
      setRefreshingAdoRelatedItems(false);
    }
  }, [id]);

  useEffect(() => {
    if (displaySubmissionStatus !== "SUBMITTED") return;
    if (adoRelatedItems || adoRelatedItemsError || refreshingAdoRelatedItems) return;
    void refreshAdoRelatedItems({ silent: true });
  }, [
    adoRelatedItems,
    adoRelatedItemsError,
    displaySubmissionStatus,
    refreshAdoRelatedItems,
    refreshingAdoRelatedItems,
  ]);

  const syncRevisionsToAdo = useCallback(async () => {
    setSyncingRevisions(true);

    try {
      const response = await fetch(`/api/workRequest/${id}/sync-revisions`, {
        method: "POST",
      });
      const result = await response.json();

      if (result.summary) {
        setRevisionSyncSummary(result.summary as RevisionSyncSummary);
      }

      refetchActivities();

      if (!response.ok) {
        toast.error(typeof result.error === "string" ? result.error : "Unable to sync revisions.");
        return;
      }

      if (result.status === "PENDING_AUTOMATION") {
        toast.info("Revision sync saved locally pending automation setup.");
      } else {
        toast.success("Updates submitted to ADO.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to sync revisions.");
    } finally {
      setSyncingRevisions(false);
    }
  }, [id, refetchActivities]);

  function startRequestDetailsEdit() {
    setRequestDetailsExpanded(false);
    setRequestDetailsForm({
      title: data.title ?? "",
      requesterName: data.requesterName ?? "",
      requesterEmail: data.requesterEmail ?? "",
      country: data.country ?? "",
      department: data.department || DEFAULT_WORK_REQUEST_DEPARTMENT,
      channel: data.channel ?? "",
      dueDate: data.dueDate ? data.dueDate.slice(0, 10) : "",
      notes: data.notes ?? "",
      customerContacts: formatWorkRequestContacts(data.contacts),
      changeReason: "",
    });
    setEditingRequestDetails(true);
  }

  async function saveRequestDetails() {
    if (!(await confirmLateUpdate())) return;

    setSavingRequestDetails(true);
    try {
      const response = await fetch(`/api/workRequest/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestDetailsForm),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to update request details.");
      }

      setData(result as WorkRequestDetailData);
      setEditingRequestDetails(false);
      refetchActivities();
      refetchRevisionSyncSummary();
      toast.success(getVersionSavedToast(adoUpdatesEnabled));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update request details.");
    } finally {
      setSavingRequestDetails(false);
    }
  }

  const requestDetailFields = (
    <>
      <DetailField label="Requester" value={data.requesterName} />
      <DetailField label="Email" value={data.requesterEmail} />
      <DetailField
        label="Shared With"
        value={
          data.contacts.length
            ? data.contacts
                .map((contact) =>
                  contact.name ? `${contact.name} <${contact.email}>` : contact.email
                )
                .join(", ")
            : null
        }
      />
      <DetailField label="Go-Live Date" value={formatDate(data.dueDate?.toString() || "") || null} />
      <DetailField label="Content Sprint" value={formatSprintMonth(resolveSprintMonth(data.dueDate, data.sprintMonth))} />
      <DetailField
        label="Country"
        value={
          data.country ? (
            <FlagLabel flag={getWorkRequestCountryFlag(data.country)}>
              {data.country}
            </FlagLabel>
          ) : null
        }
      />
      <DetailField label="Department" value={data.department || DEFAULT_WORK_REQUEST_DEPARTMENT} />
      <DetailField label="Channel" value={data.channel} />
      <DetailField label="Created" value={formatDate(data.createdAt?.toString() || "")} />
      {data.adoRequest && <DetailField label="ADO Work Request #" value={data.adoRequest} />}
      {data.userStory && <DetailField label="User Story #" value={data.userStory} />}
    </>
  );
  const requestTitle = data.title?.trim() || "Untitled Request";

  return (
    <main className="w-full">
      <div className="flex items-stretch gap-3 lg:gap-4">
        <aside className={leftRailClassName}>
          <div className="max-h-[calc(100vh-4rem)] overflow-y-auto px-4 py-3 lg:sticky lg:top-16">
            <div className="mb-4 flex flex-col items-start gap-3">
              <div className="flex w-full items-start justify-between gap-3">
                <SectionHeading>Request Details</SectionHeading>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="-mr-2 -mt-1 h-8 w-8 shrink-0"
                  aria-label="Collapse request details rail"
                  onClick={() => setLeftRailOpen(false)}
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </div>
              <div className={cn("grid w-full gap-2", editingRequestDetails ? "grid-cols-1" : "grid-cols-2")}>
                {!editingRequestDetails && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full gap-2"
                    onClick={() => setRequestDetailsExpanded(true)}
                  >
                    <Maximize2 className="h-4 w-4" />
                    Expand
                  </Button>
                )}
                <div className="[&>button]:w-full">
                  <EditActions
                    editing={editingRequestDetails}
                    saving={savingRequestDetails}
                    label="Update details"
                    onEdit={startRequestDetailsEdit}
                    onCancel={() => setEditingRequestDetails(false)}
                  />
                </div>
              </div>
            </div>
          {editingRequestDetails ? (
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Title
                </span>
                <Input value={requestDetailsForm.title} onChange={(event) => setRequestDetailsForm((current) => ({ ...current, title: event.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Requester
                </span>
                <Input value={requestDetailsForm.requesterName} onChange={(event) => setRequestDetailsForm((current) => ({ ...current, requesterName: event.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Email
                </span>
                <Input value={requestDetailsForm.requesterEmail} onChange={(event) => setRequestDetailsForm((current) => ({ ...current, requesterEmail: event.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Shared Contacts
                </span>
                <Textarea
                  value={requestDetailsForm.customerContacts}
                  onChange={(event) =>
                    setRequestDetailsForm((current) => ({
                      ...current,
                      customerContacts: event.target.value,
                    }))
                  }
                  placeholder="one.person@melaleuca.com&#10;Jane Doe <jane.doe@melaleuca.com>"
                  rows={3}
                />
                <span className="mt-1 block text-xs text-muted-foreground">
                  These contacts can view and update this request when their profile email matches.
                </span>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Go-Live Date
                </span>
                <Input type="date" value={requestDetailsForm.dueDate} onChange={(event) => setRequestDetailsForm((current) => ({ ...current, dueDate: event.target.value }))} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Country
                </span>
                <Select
                  value={requestDetailsForm.country || ""}
                  onValueChange={(value) =>
                    setRequestDetailsForm((current) => ({
                      ...current,
                      country: value,
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a country or market..." />
                  </SelectTrigger>
                  <SelectContent>
                    {requestCountryOptions.map((country) => (
                      <SelectItem key={country} value={country}>
                        <FlagLabel flag={getWorkRequestCountryFlag(country)}>
                          {country}
                        </FlagLabel>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Department
                </span>
                <Select
                  value={requestDetailsForm.department || DEFAULT_WORK_REQUEST_DEPARTMENT}
                  onValueChange={(value) =>
                    setRequestDetailsForm((current) => ({
                      ...current,
                      department: value,
                    }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a department..." />
                  </SelectTrigger>
                  <SelectContent>
                    {requestDepartmentOptions.map((department) => (
                      <SelectItem key={department} value={department}>
                        {department}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Channel
                </span>
                <Select
                  value={requestDetailsForm.channel}
                  onValueChange={(channel) => setRequestDetailsForm((current) => ({ ...current, channel }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select channel" />
                  </SelectTrigger>
                  <SelectContent>
                    {WORK_REQUEST_CHANNELS.map((channel) => (
                      <SelectItem key={channel} value={channel}>
                        {channel}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <div className="block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Description
                </span>
                <RichTextEditor
                  value={requestDetailsForm.notes}
                  onChange={(notes) => setRequestDetailsForm((current) => ({ ...current, notes }))}
                  placeholder="Add a description, formatting, links, or images for the ADO handoff..."
                  className="overflow-hidden"
                />
              </div>
              <ChangeReasonField
                value={requestDetailsForm.changeReason}
                onChange={(value) => setRequestDetailsForm((current) => ({ ...current, changeReason: value }))}
              />
              <Button
                type="button"
                className="w-full bg-primaryCol text-white"
                disabled={savingRequestDetails}
                onClick={saveRequestDetails}
              >
                Save version
              </Button>
            </div>
          ) : (
            <>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                {requestDetailFields}
              </dl>
              {initialData.canManageStatuses && <div className="mt-5"><RequestSprintControl key={`${data.id}-${data.updatedAt}`} request={{ id: data.id, dueDate: data.dueDate, sprintMonth: data.sprintMonth, updatedAt: data.updatedAt }} onSaved={(request) => { setData((current) => ({ ...current, sprintMonth: request.sprintMonth, updatedAt: request.updatedAt })); refetchActivities(); }} /></div>}
              {data.notes && (
                <div className="mt-5 pt-5 border-t">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Description
                    </dt>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => setRequestDetailsExpanded(true)}
                    >
                      Read full
                    </Button>
                  </div>
                  <div className="max-h-[420px] overflow-hidden">
                    <RichTextDisplay html={data.notes} />
                  </div>
                </div>
              )}
            </>
          )}
          </div>
        </aside>
        <aside className={leftRailCollapsedClassName}>
          <RailTab
            side="left"
            label="Request details"
            icon={Info}
            onClick={toggleLeftRail}
          />
        </aside>

        <div className="min-w-0 flex-1 flex flex-col gap-4 px-4 pb-12 pt-4 sm:px-6 2xl:px-8">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
            {requestTitle}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Request #{data.id}</p>
        </div>
        <Card className={cn("min-w-0 px-5 py-5 sm:px-6", !hasItems && "border-primaryCol ring-1 ring-primaryCol/20")}>
          <div className="flex items-center justify-between mb-5">
            <div>
              <SectionHeading>Work Items</SectionHeading>
              {departmentLabel && !isHandoffState && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Showing add options for {departmentLabel}
                </p>
              )}
              {isHandoffState && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Additional items and edits are saved as versions for the existing ADO request.
                </p>
              )}
            </div>
            {hasItems && (
              <AddItemDropdown
                requestId={id}
                onNavigate={router.push}
                visibleTypeIds={visibleWorkItemTypeIds}
              />
            )}
          </div>

          {adoUpdateNeeded && (
            <AdoUpdateNeededNotice
              pendingCount={revisionSyncSummary.pendingCount}
              syncing={syncingRevisions}
              onSync={syncRevisionsToAdo}
              className="mb-5"
            />
          )}

          {hasItems ? (
            <div className="flex flex-col gap-6">
              {(skuData?.length ?? 0) > 0 && (
                <WorkItemSection label="SKU Requests" icon={Package} count={skuData!.length}>
                  <OpenStockEditList
                    items={skuData!}
                    requestId={id}
                    onUpdated={handleWorkItemUpdated}
                    adoUpdatesEnabled={adoUpdatesEnabled}
                    canManageStatuses={canManageStatuses}
                    getStatusRecord={getWorkItemStatusRecord}
                    onStatusChange={updateWorkItemLifecycleStatus}
                    confirmLateUpdate={confirmLateUpdate}
                  />
                </WorkItemSection>
              )}
              {(coupons.length > 0 || couponWorkbookUploads.length > 0) && (
                <WorkItemSection
                  label="Coupons / Promos"
                  icon={Tag}
                  count={coupons.length + couponWorkbookUploads.length}
                >
                  {couponWorkbookUploads.length > 0 && (
                    <WorkbookUploadsTable
                      uploads={couponWorkbookUploads}
                      requestId={id}
                      onUpdated={handleWorkItemUpdated}
                      adoUpdatesEnabled={adoUpdatesEnabled}
                      entityType="coupon-promo-workbook"
                      kindLabel="Coupon / Promo"
                      confirmLateUpdate={confirmLateUpdate}
                    />
                  )}
                  {coupons.length > 0 && (
                    <div className={couponWorkbookUploads.length > 0 ? "mt-4" : undefined}>
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Legacy structured coupon records
                      </div>
                      <CouponsTable
                        coupons={coupons}
                        requestId={id}
                        onUpdated={handleWorkItemUpdated}
                        adoUpdatesEnabled={adoUpdatesEnabled}
                        confirmLateUpdate={confirmLateUpdate}
                      />
                    </div>
                  )}
                </WorkItemSection>
              )}
              {incrementalPromoUploads.length > 0 && (
                <WorkItemSection label="Incremental Promo Workbooks" icon={Upload} count={incrementalPromoUploads.length}>
                  <WorkbookUploadsTable
                    uploads={incrementalPromoUploads}
                    requestId={id}
                    onUpdated={handleWorkItemUpdated}
                    adoUpdatesEnabled={adoUpdatesEnabled}
                    entityType="upload-promo"
                    kindLabel="Incremental Promo"
                    confirmLateUpdate={confirmLateUpdate}
                  />
                </WorkItemSection>
              )}
              {pdpRequests.length > 0 && (
                <WorkItemSection label="Detail Page Requests" icon={LayoutTemplate} count={pdpRequests.length}>
                  <PdpRequestsList
                    items={pdpRequests}
                    requestId={id}
                    onUpdated={handleWorkItemUpdated}
                    adoUpdatesEnabled={adoUpdatesEnabled}
                    confirmLateUpdate={confirmLateUpdate}
                  />
                </WorkItemSection>
              )}
              {generalWebRequests.length > 0 && (
                <WorkItemSection label="General Web Requests" icon={Globe2} count={generalWebRequests.length}>
                  <GeneralWebRequestsList
                    items={generalWebRequests}
                    requestId={id}
                    onUpdated={handleWorkItemUpdated}
                    adoUpdatesEnabled={adoUpdatesEnabled}
                    confirmLateUpdate={confirmLateUpdate}
                  />
                </WorkItemSection>
              )}
              {emailRequest && (
                <WorkItemSection label="Email Request Form" icon={Mail}>
                  <EmailRequestCard
                    email={emailRequest}
                    requestId={id}
                    onUpdated={handleWorkItemUpdated}
                    adoUpdatesEnabled={adoUpdatesEnabled}
                    confirmLateUpdate={confirmLateUpdate}
                  />
                </WorkItemSection>
              )}
              {smsNotification && (
                <WorkItemSection label="SMS / Push Campaign" icon={MessageSquare}>
                  <SmsNotificationCard
                    sms={smsNotification}
                    requestId={id}
                    onUpdated={handleWorkItemUpdated}
                    adoUpdatesEnabled={adoUpdatesEnabled}
                    confirmLateUpdate={confirmLateUpdate}
                  />
                </WorkItemSection>
              )}
              {whatsappRequest && (
                <WorkItemSection label="MX WhatsApp Request Form" icon={MessageSquare}>
                  <WhatsappRequestCard
                    whatsapp={whatsappRequest}
                    requestId={id}
                    onUpdated={handleWorkItemUpdated}
                    adoUpdatesEnabled={adoUpdatesEnabled}
                    confirmLateUpdate={confirmLateUpdate}
                  />
                </WorkItemSection>
              )}
              {growUpdates.length > 0 && (
                <WorkItemSection label="GROW Updates" icon={TrendingUp} count={growUpdates.length}>
                  <GrowUpdatesTable
                    items={growUpdates}
                    requestId={id}
                    canRemove={!isHandoffState}
                    onRemove={removeGrowUpdateDraft}
                  />
                </WorkItemSection>
              )}
            </div>
          ) : (
            <WorkItemPicker
              requestId={id}
              onNavigate={router.push}
              visibleTypeIds={visibleWorkItemTypeIds}
            />
          )}
        </Card>

        </div>

        <aside className={rightRailCollapsedClassName}>
          <RailTab
            side="right"
            label="Status & activity"
            icon={Clock3}
            onClick={toggleRightRail}
          />
        </aside>

        <aside className={rightRailClassName}>
          <div className="max-h-[calc(100vh-4rem)] overflow-y-auto 2xl:sticky 2xl:top-16">
            <section className="border-b px-4 py-3">
              <RequestLifecyclePanel
                status={requestLifecycleStatus}
                reason={requestLifecycleReason}
                canManage={canManageStatuses}
                onChange={updateRequestLifecycleStatus}
                action={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="-mr-2 -mt-1 h-8 w-8 shrink-0"
                    aria-label="Collapse status and activity rail"
                    onClick={() => setRightRailOpen(false)}
                  >
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                }
              />
            </section>
            <section className="border-b px-4 py-4">
              <ReviewSubmitPanel
                readiness={submissionReadiness}
                status={displaySubmissionStatus}
                draftSubmitting={draftSubmitting}
                submitting={submitting}
                onSubmitDraft={submitDraftWorkRequest}
                onSubmit={submitWorkRequest}
                onSyncRevisions={syncRevisionsToAdo}
                syncingRevisions={syncingRevisions}
                revisionSyncSummary={revisionSyncSummary}
                draftSubmittedAt={data.draftSubmittedAt}
                submittedAt={data.submittedAt}
                error={data.submissionError}
                adoWorkRequestId={data.adoWorkRequestId ?? data.adoRequest}
                adoWorkRequestUrl={data.adoWorkRequestUrl}
                adoState={data.adoState}
                adoStateReason={data.adoStateReason}
                adoStateUpdatedAt={data.adoStateUpdatedAt}
                refreshingAdoStatus={refreshingAdoStatus}
                onRefreshAdoStatus={refreshAdoStatus}
                userStory={data.userStory}
                adoRelatedItems={adoRelatedItems}
                adoRelatedItemsError={adoRelatedItemsError}
                refreshingAdoRelatedItems={refreshingAdoRelatedItems}
                onRefreshAdoRelatedItems={refreshAdoRelatedItems}
              />
            </section>

            <ActivityTimeline activities={activities} />
          </div>
        </aside>
      </div>
      <AlertDialog
        open={lateUpdateWarning?.open ?? false}
        onOpenChange={(open) => {
          if (!open) resolveLateUpdateWarning(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update may need Program Management approval</AlertDialogTitle>
            <AlertDialogDescription>
              This request is within {initialData.updateApprovalWarningDays} days of its go-live
              date
              {lateUpdateWarning
                ? ` (${formatDate(lateUpdateWarning.dueDate.toISOString())}).`
                : "."}{" "}
              Updates this close to go live may need approval from Program Management before
              they can be worked.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => resolveLateUpdateWarning(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => resolveLateUpdateWarning(true)}>
              Continue with update
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {requestDetailsExpanded && (
        <div
          className="fixed inset-0 z-50 bg-black/35 px-4 py-6 sm:px-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expanded-request-details-title"
        >
          <div className="mx-auto flex h-full max-w-5xl flex-col overflow-hidden rounded-xl border bg-background shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Request #{data.id}
                </p>
                <h2
                  id="expanded-request-details-title"
                  className="mt-1 text-2xl font-bold leading-tight sm:text-3xl"
                >
                  {data.title ?? "Untitled Request"}
                </h2>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                aria-label="Close expanded request details"
                onClick={() => setRequestDetailsExpanded(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[300px_minmax(0,1fr)]">
              <aside className="border-b p-5 sm:p-6 lg:border-b-0 lg:border-r">
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                  {requestDetailFields}
                </dl>
              </aside>
              <section className="min-h-0 overflow-y-auto p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Description
                  </h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={startRequestDetailsEdit}
                  >
                    Update details
                  </Button>
                </div>
                {data.notes ? (
                  <div className="max-w-3xl">
                    <RichTextDisplay html={data.notes} />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No description provided.</p>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-2xl font-semibold leading-tight">{children}</h2>;
}

function RailTab({
  side,
  label,
  icon: Icon,
  onClick,
}: {
  side: "left" | "right";
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  const ArrowIcon = side === "left" ? ArrowRight : ArrowLeft;

  return (
    <button
      type="button"
      className={cn(
        "sticky top-16 flex min-h-[calc(100vh-4rem)] w-11 flex-col items-center gap-3 bg-muted/30 px-2 py-4 text-muted-foreground transition-colors hover:bg-primaryCol/5 hover:text-foreground",
        side === "left" ? "border-r" : "border-l"
      )}
      onClick={onClick}
      aria-label={`Open ${label}`}
      title={label}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 text-center text-[11px] font-semibold uppercase tracking-wide [writing-mode:vertical-rl]">
        {label}
      </span>
      <ArrowIcon className="h-4 w-4 shrink-0" />
    </button>
  );
}

const ACTIVITY_FILTERS: { id: ActivityFilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "request", label: "Request" },
  { id: "work-items", label: "Work items" },
  { id: "ado", label: "ADO" },
  { id: "versions", label: "Versions" },
];

function ActivityTimeline({ activities }: { activities: ActivityData[] }) {
  const [activeFilter, setActiveFilter] = useState<ActivityFilterId>("all");
  const [expanded, setExpanded] = useState(false);
  const filteredActivities = activities.filter((activity) =>
    matchesActivityFilter(activity, activeFilter)
  );
  const visibleActivities = expanded ? filteredActivities : activities.slice(0, 1);
  const groupedActivities = groupActivitiesByDate(visibleActivities);
  const hiddenCount = Math.max(activities.length - 1, 0);

  return (
    <section>
      <div className="px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <History className="h-5 w-5 shrink-0 text-primaryCol" />
            <SectionHeading>Activity Timeline</SectionHeading>
          </div>
          {activities.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-mr-2 h-8 shrink-0 px-2 text-xs"
              onClick={() => setExpanded((current) => !current)}
            >
              {expanded ? "Show less" : `${hiddenCount} more`}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
            </Button>
          )}
        </div>

        {expanded && activities.length > 0 && (
          <div className="mt-4">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="w-full justify-between">
                  <span className="text-muted-foreground">Filter</span>
                  <span className="font-semibold text-foreground">
                    {ACTIVITY_FILTERS.find((filter) => filter.id === activeFilter)?.label ?? "All"}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                {ACTIVITY_FILTERS.map((filter) => (
                  <DropdownMenuItem
                    key={filter.id}
                    className="cursor-pointer"
                    onClick={() => setActiveFilter(filter.id)}
                  >
                    <span className="flex-1">{filter.label}</span>
                    {activeFilter === filter.id && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-primaryCol" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {activities.length === 0 ? (
        <div className="px-4 pb-4">
          <div className="rounded-md border border-dashed px-4 py-6 text-sm text-muted-foreground">
            Activity will appear here as this request and its work items change.
          </div>
        </div>
      ) : visibleActivities.length === 0 ? (
        <div className="px-4 pb-4">
          <div className="rounded-md border border-dashed px-4 py-6 text-sm text-muted-foreground">
            No activity matches this filter.
          </div>
        </div>
      ) : (
        <div className="px-4 pb-4">
          <div className="space-y-5">
            {groupedActivities.map((group) => (
              <section key={group.label}>
                <div className="-mx-1 mb-3 bg-muted/95 px-1 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </div>
                <ol className="relative flex flex-col gap-4">
                  {group.items.map((activity, index) => (
                    <ActivityTimelineItem
                      key={activity.id}
                      activity={activity}
                      isLast={index === group.items.length - 1}
                    />
                  ))}
                </ol>
              </section>
            ))}
          </div>
          {!expanded && hiddenCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4 w-full justify-between"
              onClick={() => setExpanded(true)}
            >
              Show full timeline
              <span className="text-muted-foreground">{hiddenCount} older</span>
            </Button>
          )}
          {expanded && activities.length >= 50 && (
            <div className="mt-5 rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              Showing the latest 50 activities.
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ActivityTimelineItem({
  activity,
  isLast,
}: {
  activity: ActivityData;
  isLast: boolean;
}) {
  const version = getActivityVersion(activity);

  return (
    <li className="relative flex gap-3">
      <div className="flex flex-col items-center">
        <span className="mt-1 flex h-7 w-7 items-center justify-center rounded-full border bg-background">
          <ActivityIcon action={activity.action} />
        </span>
        {!isLast && <span className="mt-2 h-full min-h-8 w-px bg-border" />}
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold leading-tight">{activity.title}</p>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {formatEntityType(activity.entityType)}
          </span>
          {version && (
            <span className="rounded-full border border-primaryCol/20 bg-primaryCol/10 px-2 py-0.5 text-[11px] font-semibold text-primaryCol">
              Version {version}
            </span>
          )}
        </div>
        {activity.description && (
          <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
            {activity.description}
          </p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <span>{formatActivityTime(activity.createdAt)}</span>
          {activity.actorName && (
            <>
              <Dot className="h-3 w-3" />
              <span>{activity.actorName}</span>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

function ActivityIcon({ action }: { action: string }) {
  if (action.includes("failed") || action.includes("blocked")) {
    return <AlertCircle className="h-3.5 w-3.5 text-destructive" />;
  }
  if (action.includes("pending")) {
    return <Clock3 className="h-3.5 w-3.5 text-amber-600" />;
  }
  if (action.includes("submitted") || action.includes("created")) {
    return <CheckCircle2 className="h-3.5 w-3.5 text-primaryCol" />;
  }
  return <CircleDot className="h-3.5 w-3.5 text-muted-foreground" />;
}

function matchesActivityFilter(activity: ActivityData, filter: ActivityFilterId) {
  if (filter === "all") return true;
  if (filter === "request") return activity.entityType === "work-request";
  if (filter === "work-items") {
    return activity.entityType !== "work-request" && !isAdoActivity(activity);
  }
  if (filter === "ado") return isAdoActivity(activity);
  if (filter === "versions") {
    return Boolean(getActivityVersion(activity)) || activity.action.includes("revision");
  }
  return true;
}

function isAdoActivity(activity: ActivityData) {
  const combined = `${activity.action} ${activity.title} ${activity.description ?? ""}`.toLowerCase();
  return combined.includes("ado") || combined.includes("azure") || combined.includes("sync");
}

function groupActivitiesByDate(activities: ActivityData[]) {
  return activities.reduce<{ label: string; items: ActivityData[] }[]>((groups, activity) => {
    const label = formatActivityDay(activity.createdAt);
    const existing = groups.find((group) => group.label === label);
    if (existing) {
      existing.items.push(activity);
    } else {
      groups.push({ label, items: [activity] });
    }
    return groups;
  }, []);
}

function formatEntityType(entityType: string) {
  return entityType
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getActivityVersion(activity: ActivityData) {
  if (activity.metadataJson) {
    try {
      const metadata = JSON.parse(activity.metadataJson) as { version?: unknown };
      if (typeof metadata.version === "number") return metadata.version;
      if (typeof metadata.version === "string" && metadata.version.trim()) {
        const parsed = Number(metadata.version);
        if (Number.isFinite(parsed)) return parsed;
      }
    } catch {
      // Fall through to creation fallback below.
    }
  }

  if (
    activity.action === "request.created" ||
    activity.action === "work-item.created"
  ) {
    return 1;
  }

  return null;
}

function formatActivityDay(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (isSameCalendarDay(date, today)) return "Today";
  if (isSameCalendarDay(date, yesterday)) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  }).format(date);
}

function formatActivityTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function isSameCalendarDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// ── Work item section wrapper ─────────────────────────────────────

function ReviewSubmitPanel({
  readiness,
  status,
  draftSubmitting,
  submitting,
  onSubmitDraft,
  onSubmit,
  onSyncRevisions,
  syncingRevisions,
  revisionSyncSummary,
  draftSubmittedAt,
  submittedAt,
  error,
  adoWorkRequestId,
  adoWorkRequestUrl,
  adoState,
  adoStateReason,
  adoStateUpdatedAt,
  refreshingAdoStatus,
  onRefreshAdoStatus,
  userStory,
  adoRelatedItems,
  adoRelatedItemsError,
  refreshingAdoRelatedItems,
  onRefreshAdoRelatedItems,
}: {
  readiness: SubmissionReadiness;
  status: WorkRequestSubmissionStatus;
  draftSubmitting: boolean;
  submitting: boolean;
  onSubmitDraft: () => void;
  onSubmit: () => void;
  onSyncRevisions: () => void;
  syncingRevisions: boolean;
  revisionSyncSummary: RevisionSyncSummary;
  draftSubmittedAt?: string | null;
  submittedAt?: string | null;
  error?: string | null;
  adoWorkRequestId?: string | null;
  adoWorkRequestUrl?: string | null;
  adoState?: string | null;
  adoStateReason?: string | null;
  adoStateUpdatedAt?: string | null;
  refreshingAdoStatus: boolean;
  onRefreshAdoStatus: () => void;
  userStory?: string | null;
  adoRelatedItems: AdoRelatedItemsResult | null;
  adoRelatedItemsError: string | null;
  refreshingAdoRelatedItems: boolean;
  onRefreshAdoRelatedItems: () => void;
}) {
  const isSubmitted = status === "SUBMITTED";
  const isDraftSubmitted = status === "DRAFT_SUBMITTED";
  const isPendingAutomation = status === "PENDING_AUTOMATION";
  const canSubmitDraft =
    readiness.isReady &&
    !isDraftSubmitted &&
    !isSubmitted &&
    !isPendingAutomation &&
    !draftSubmitting &&
    !submitting;
  const canSubmit = readiness.isReady && !isSubmitted && !submitting && !draftSubmitting;

  if (isSubmitted || isPendingAutomation || isDraftSubmitted) {
    return (
      <div>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <SectionHeading>Azure DevOps</SectionHeading>
            <div className="mt-2 flex items-center gap-2">
              {isSubmitted ? (
                <CheckCircle2 className="h-4 w-4 text-primaryCol shrink-0" />
              ) : isDraftSubmitted ? (
                <CircleDot className="h-4 w-4 text-blue-700 shrink-0" />
              ) : (
                <Clock3 className="h-4 w-4 text-amber-700 shrink-0" />
              )}
              <p className="text-sm font-semibold">
                {isSubmitted
                  ? "Submitted to Azure DevOps"
                  : isDraftSubmitted
                    ? "Draft submitted for review"
                    : "Pending automation setup"}
              </p>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {isSubmitted
                ? "Submitted. Later edits are tracked as new versions."
                : isDraftSubmitted
                  ? "Handed off internally, not submitted to Azure DevOps yet."
                  : "Saved locally. Configure the Flow URL to send it to Azure DevOps."}
            </p>
          </div>
          <AdoSubmissionStatusIndicator status={status} />
        </div>

        <div
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            isSubmitted
              ? "border-primaryCol/20 bg-primaryCol/5"
              : isDraftSubmitted
                ? "border-blue-200 bg-blue-50/60"
              : "border-border bg-muted/20"
          )}
        >
          <div className="space-y-3">
            {isDraftSubmitted && (
              <StatusMetaRow
                label="Draft submitted"
                value={draftSubmittedAt ? formatDate(draftSubmittedAt) : "Not recorded"}
              />
            )}
            {!isDraftSubmitted && (
              <StatusMetaRow
                label="Submitted"
                value={submittedAt ? formatDate(submittedAt) : "Not recorded"}
              />
            )}
            <StatusMetaRow
              label="ADO Request"
              value={
                adoWorkRequestId
                  ? `#${adoWorkRequestId}`
                  : isSubmitted
                    ? "Created"
                    : "Not submitted"
              }
            />
            {isSubmitted && (
              <StatusMetaRow
                label="ADO State"
                value={<AdoStateIndicator state={adoState} />}
                detail={adoStateReason}
              />
            )}
            <StatusMetaRow
              label="Work Items"
              value={`${readiness.itemCounts.total} versioned`}
            />
          </div>
          {(adoWorkRequestUrl || (isSubmitted && adoWorkRequestId)) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {adoWorkRequestUrl && (
                <a
                  href={adoWorkRequestUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-medium text-primaryCol hover:underline"
                >
                  Open in Azure DevOps
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {isSubmitted && adoWorkRequestId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5"
                  disabled={refreshingAdoStatus}
                  onClick={onRefreshAdoStatus}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", refreshingAdoStatus && "animate-spin")} />
                  Refresh status
                </Button>
              )}
            </div>
          )}
          {adoStateUpdatedAt && (
            <p className="mt-2 text-xs text-muted-foreground">
              ADO status checked {formatDate(adoStateUpdatedAt)}
            </p>
          )}
        </div>

        {isSubmitted && (
          <AdoRelatedItemsPanel
            relatedItems={adoRelatedItems}
            fallbackUserStoryId={userStory}
            error={adoRelatedItemsError}
            refreshing={refreshingAdoRelatedItems}
            onRefresh={onRefreshAdoRelatedItems}
          />
        )}

        {isSubmitted && (
          revisionSyncSummary.pendingCount > 0 ? (
            <AdoUpdateNeededNotice
              pendingCount={revisionSyncSummary.pendingCount}
              syncing={syncingRevisions}
              onSync={onSyncRevisions}
              className="mt-4"
              compact
            />
          ) : (
            <div className="mt-4 rounded-lg border bg-muted/20 px-4 py-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">ADO updates current</div>
                  <p className="mt-1 text-muted-foreground">
                    All item and version updates have been submitted to ADO.
                  </p>
                  {revisionSyncSummary.latestSyncedAt && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Last submitted {formatDate(revisionSyncSummary.latestSyncedAt)}
                    </p>
                  )}
                </div>
                {revisionSyncSummary.failedCount > 0 && (
                  <span className="rounded-full border border-destructive/25 bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                    {revisionSyncSummary.failedCount} failed
                  </span>
                )}
              </div>
            </div>
          )
            )}

        {isPendingAutomation && (
          <Button
            type="button"
            className="mt-4 w-full bg-primaryCol text-white"
            disabled={!canSubmit}
            onClick={onSubmit}
          >
            <Send className="h-4 w-4" />
            Retry ADO submission
          </Button>
        )}

        {isDraftSubmitted && (
          <Button
            type="button"
            className="mt-4 w-full bg-primaryCol text-white"
            disabled={!canSubmit}
            onClick={onSubmit}
          >
            <Send className="h-4 w-4" />
            {submitting ? "Submitting to ADO..." : "Submit to ADO"}
          </Button>
        )}

      </div>
    );
  }

  return (
      <div>
      <div className="mb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <SectionHeading>Azure DevOps</SectionHeading>
            <p className="mt-1 text-sm text-muted-foreground">
              {readiness.isReady
                ? "Ready to submit."
                : "Complete the work item requirements before submitting."}
            </p>
          </div>
          <AdoSubmissionStatusIndicator status={status} />
        </div>
      </div>

      {!readiness.isReady && (
        <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4" />
            Missing requirements
          </div>
          <ul className="list-disc space-y-1 pl-5">
            {readiness.errors.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {status === "SUBMISSION_FAILED" && error && (
        <div className="mb-5 rounded-lg border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {isPendingAutomation && error && (
        <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {error}
        </div>
      )}

      {isSubmitted && (
        <div className="mb-5 rounded-lg border border-primaryCol/20 bg-primaryCol/5 px-4 py-3 text-sm">
          <div className="font-semibold text-primaryCol">Submitted</div>
          {submittedAt && (
            <p className="mt-1 text-muted-foreground">Submitted {formatDate(submittedAt)}</p>
          )}
          {adoWorkRequestId && (
            <p className="mt-2 font-medium">ADO Work Request #{adoWorkRequestId}</p>
          )}
          {adoWorkRequestUrl && (
            <a
              href={adoWorkRequestUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-medium text-primaryCol hover:underline"
            >
              Open in Azure DevOps
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      <div className="space-y-2">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={!canSubmitDraft}
          onClick={onSubmitDraft}
        >
          <CircleDot className="h-4 w-4" />
          {draftSubmitting ? "Submitting draft..." : "Submit draft for review"}
        </Button>
        <Button
          type="button"
          className={cn(
            "w-full text-white",
            status === "SUBMISSION_FAILED"
              ? "bg-destructive hover:bg-destructive/90"
              : "bg-primaryCol"
          )}
          disabled={!canSubmit}
          onClick={onSubmit}
        >
          {status === "SUBMISSION_FAILED" ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {status === "SUBMISSION_FAILED" || isPendingAutomation
            ? "Retry submit"
            : "Submit to ADO"}
        </Button>
      </div>
    </div>
  );
}

function AdoRelatedItemsPanel({
  relatedItems,
  fallbackUserStoryId,
  error,
  refreshing,
  onRefresh,
}: {
  relatedItems: AdoRelatedItemsResult | null;
  fallbackUserStoryId?: string | null;
  error: string | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const fallbackItems: AdoRelatedItem[] = fallbackUserStoryId?.trim()
    ? [
        {
          id: fallbackUserStoryId.trim(),
          url: null,
          workItemType: "User Story",
          title: "Linked User Story",
          state: null,
          assignedTo: null,
          parentId: relatedItems?.parentId ?? null,
          relationType: "Stored from submission response",
          depth: 1,
          children: [],
        },
      ]
    : [];
  const displayItems =
    relatedItems && relatedItems.items.length > 0 ? relatedItems.items : fallbackItems;
  const itemCount = relatedItems?.flatItems.length ?? fallbackItems.length;

  return (
    <div className="mt-4 rounded-lg border bg-background px-4 py-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-semibold">Related ADO items</div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0 gap-1.5"
          disabled={refreshing}
          onClick={onRefresh}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}
        </div>
      )}

      {!error && !relatedItems && fallbackItems.length === 0 && (
        <div className="mt-3 rounded-md border border-dashed bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
          Related ADO items have not been checked yet.
        </div>
      )}

      {relatedItems && itemCount === 0 && (
        <div className="mt-3 rounded-md border border-dashed bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
          No linked ADO items were returned yet.
        </div>
      )}

      {itemCount > 0 && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {itemCount} linked item{itemCount === 1 ? "" : "s"}
            </span>
            {relatedItems && <span>Checked {formatDate(relatedItems.fetchedAt)}</span>}
          </div>
          <AdoRelatedItemTree items={displayItems} />
          {relatedItems?.rawWarning && (
            <p className="text-xs text-muted-foreground">{relatedItems.rawWarning}</p>
          )}
        </div>
      )}
    </div>
  );
}

function AdoRelatedItemTree({ items }: { items: AdoRelatedItem[] }) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <AdoRelatedItemRow key={`${item.id}-${item.parentId ?? "root"}`} item={item} />
      ))}
    </div>
  );
}

function formatAdoRelationType(value: string | null) {
  if (!value) return null;
  const rawLabel = value.includes(".") ? value.split(".").at(-1) : value;
  return rawLabel
    ?.replace(/-/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim() || null;
}

function AdoRelatedItemRow({ item }: { item: AdoRelatedItem }) {
  const typeLabel = item.workItemType ?? formatAdoRelationType(item.relationType) ?? "Work item";
  const title = item.title ?? "Linked work item";

  return (
    <div>
      <div
        className={cn(
          "rounded-md border bg-muted/20 px-3 py-2",
          item.depth > 1 && "ml-4"
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {typeLabel}
              </span>
              <span className="text-xs text-muted-foreground">#{item.id}</span>
              {item.state && <AdoStateIndicator state={item.state} />}
            </div>
            <div className="mt-1 font-medium leading-snug">{title}</div>
            {item.assignedTo && (
              <div className="mt-1 text-xs text-muted-foreground">
                Assigned to {item.assignedTo}
              </div>
            )}
          </div>
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 text-muted-foreground hover:text-primaryCol"
              aria-label={`Open ${typeLabel} ${item.id} in Azure DevOps`}
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>
      {item.children.length > 0 && (
        <div className="mt-2 space-y-2">
          {item.children.map((child) => (
            <AdoRelatedItemRow key={`${child.id}-${child.parentId ?? item.id}`} item={child} />
          ))}
        </div>
      )}
    </div>
  );
}

function AdoSubmissionStatusIndicator({ status }: { status: WorkRequestSubmissionStatus }) {
  const style = SUBMISSION_STATUS_INDICATOR_STYLES[status];

  return (
    <span className="inline-flex items-center gap-2 pt-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        ADO
      </span>
      <span className={cn("h-2 w-2 rounded-full", style.dot)} aria-hidden="true" />
      <span className={cn("text-sm font-semibold", style.text)}>
        {SUBMISSION_STATUS_LABELS[status]}
      </span>
    </span>
  );
}

function RequestLifecycleBadge({ status }: { status: RequestLifecycleStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        REQUEST_LIFECYCLE_STYLES[status]
      )}
    >
      {REQUEST_LIFECYCLE_LABELS[status]}
    </span>
  );
}

function WorkItemLifecycleBadge({ status }: { status: WorkItemLifecycleStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        WORK_ITEM_LIFECYCLE_STYLES[status]
      )}
    >
      {WORK_ITEM_LIFECYCLE_LABELS[status]}
    </span>
  );
}

function WorkItemLifecycleControl({
  status,
  canManage,
  onChange,
}: {
  status: WorkItemLifecycleStatus;
  canManage: boolean;
  onChange: (status: WorkItemLifecycleStatus, reason?: string) => void;
}) {
  const [pendingStatus, setPendingStatus] = useState<WorkItemLifecycleStatus | null>(null);
  const [reason, setReason] = useState("");

  if (!canManage) return <WorkItemLifecycleBadge status={status} />;

  const selectedStatus = pendingStatus ?? status;
  const hasPendingChange = pendingStatus !== null && pendingStatus !== status;

  function cancelPendingChange() {
    setPendingStatus(null);
    setReason("");
  }

  function submitPendingChange() {
    if (!hasPendingChange) return;
    onChange(selectedStatus, reason.trim());
    cancelPendingChange();
  }

  return (
    <Popover open={hasPendingChange}>
      <PopoverAnchor asChild>
        <div className="min-w-[96px]">
          <Select
            value={selectedStatus}
            onValueChange={(value) => setPendingStatus(value as WorkItemLifecycleStatus)}
          >
            <SelectTrigger
              aria-label="Work item status"
              className={cn(
                "h-6 w-full rounded-full px-2.5 py-0 text-xs font-semibold shadow-none transition-colors [&>svg]:h-3 [&>svg]:w-3",
                WORK_ITEM_LIFECYCLE_STYLES[selectedStatus]
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WORK_ITEM_LIFECYCLE_STATUSES.map((itemStatus) => (
                <SelectItem key={itemStatus} value={itemStatus}>
                  {WORK_ITEM_LIFECYCLE_LABELS[itemStatus]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PopoverAnchor>

      <PopoverContent align="start" side="bottom" sideOffset={6} className="w-80 p-2">
          <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Update reason optional
          </label>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={`Optional note for ${WORK_ITEM_LIFECYCLE_LABELS[selectedStatus]}`}
            className="mt-1 min-h-16 resize-none text-sm"
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={cancelPendingChange}>
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={submitPendingChange}>
              Update status
            </Button>
          </div>
      </PopoverContent>
    </Popover>
  );
}

function RequestLifecyclePanel({
  status,
  reason,
  canManage,
  onChange,
  action,
}: {
  status: RequestLifecycleStatus;
  reason: string | null;
  canManage: boolean;
  onChange: (status: RequestLifecycleStatus, reason?: string) => void;
  action?: ReactNode;
}) {
  const [pendingStatus, setPendingStatus] = useState<RequestLifecycleStatus | null>(null);
  const [updateReason, setUpdateReason] = useState("");
  const selectedStatus = pendingStatus ?? status;
  const hasPendingChange = pendingStatus !== null && pendingStatus !== status;

  function cancelPendingChange() {
    setPendingStatus(null);
    setUpdateReason("");
  }

  function submitPendingChange() {
    if (!hasPendingChange) return;
    onChange(selectedStatus, updateReason.trim());
    cancelPendingChange();
  }

  return (
    <div>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionHeading>Request Status</SectionHeading>
          <p className="mt-1 text-sm text-muted-foreground">
            Internal status for the brand team.
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-1">
          <RequestLifecycleBadge status={status} />
          {action}
        </div>
      </div>

      {canManage && (
        <div className="mb-4 space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Admin status
          </label>
          <Select value={selectedStatus} onValueChange={(value) => setPendingStatus(value as RequestLifecycleStatus)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REQUEST_LIFECYCLE_STATUSES.map((itemStatus) => (
                <SelectItem key={itemStatus} value={itemStatus}>
                  {REQUEST_LIFECYCLE_LABELS[itemStatus]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasPendingChange && (
            <div className="rounded-lg border bg-background p-3 shadow-sm">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Update reason optional
              </label>
              <Textarea
                value={updateReason}
                onChange={(event) => setUpdateReason(event.target.value)}
                placeholder={`Optional note for ${REQUEST_LIFECYCLE_LABELS[selectedStatus]}`}
                className="mt-1 min-h-20 resize-none text-sm"
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={cancelPendingChange}>
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={submitPendingChange}>
                  Update status
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {reason && (
        <div className="border-t pt-3 text-sm text-muted-foreground">
          <span className="text-xs font-semibold uppercase tracking-wide">
            Latest note
          </span>
          <p className="mt-1 leading-relaxed">{reason}</p>
        </div>
      )}
    </div>
  );
}

function AdoStateIndicator({ state }: { state?: string | null }) {
  const label = state?.trim() || "Not checked";
  const style =
    ADO_STATE_STYLES[label.toLowerCase()] ??
    { dot: "bg-muted-foreground/50", text: "text-muted-foreground" };

  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn("h-2 w-2 rounded-full", style.dot)} aria-hidden="true" />
      <span className={cn("text-sm font-medium", style.text)}>{label}</span>
    </span>
  );
}

function StatusMetaRow({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail?: string | null;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b pb-3 last:border-b-0 last:pb-0">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 text-right">
        <span className="block text-sm font-medium">{value}</span>
        {detail && (
          <span className="mt-0.5 block text-xs font-normal leading-snug text-muted-foreground">
            {detail}
          </span>
        )}
      </span>
    </div>
  );
}

function AdoUpdateNeededNotice({
  pendingCount,
  syncing,
  onSync,
  className,
  compact = false,
}: {
  pendingCount: number;
  syncing: boolean;
  onSync: () => void;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("rounded-lg border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm text-amber-950", className)}>
      <div
        className={cn(
          "flex flex-col gap-3",
          !compact && "sm:flex-row sm:items-start sm:justify-between"
        )}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>ADO update needed</span>
          </div>
          <p className="mt-1 leading-relaxed text-amber-900">
            {pendingCount} item or version update{pendingCount === 1 ? "" : "s"} saved locally and not yet submitted to Azure DevOps.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className={cn("bg-primaryCol text-white", compact ? "w-full" : "shrink-0")}
          disabled={syncing}
          onClick={onSync}
        >
          <Send className="h-3.5 w-3.5" />
          {syncing ? "Submitting..." : "Submit updates to ADO"}
        </Button>
      </div>
    </div>
  );
}

function getVersionSavedToast(adoUpdatesEnabled: boolean) {
  return adoUpdatesEnabled
    ? "Version saved. Submit updates to ADO when ready."
    : "Version saved.";
}

function WorkItemSection({
  label,
  icon: Icon,
  count,
  children,
}: {
  label: string;
  icon: LucideIcon;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <Icon className="h-5 w-5 text-muted-foreground" />
        <h3 className="text-lg font-semibold text-foreground">
          {label}
          {count !== undefined && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">({count})</span>
          )}
        </h3>
      </div>
      {children}
    </div>
  );
}

// ── Coupons table ─────────────────────────────────────────────────

function WorkItemTableShell({
  children,
  minWidth = "min-w-[920px]",
}: {
  children: ReactNode;
  minWidth?: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-background shadow-sm">
      <div className="overflow-x-auto">
        <table className={cn("w-full text-sm", minWidth)}>{children}</table>
      </div>
    </div>
  );
}

function WorkItemTableHead({ children }: { children: ReactNode }) {
  return (
    <thead className="border-b bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
      <tr>{children}</tr>
    </thead>
  );
}

function WorkItemTableHeaderCell({
  children,
  align = "left",
  className,
}: {
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <th
      className={cn(
        "px-3 py-3 font-semibold",
        align === "right" ? "text-right" : "text-left",
        className
      )}
    >
      {children}
    </th>
  );
}

function WorkItemSingleRecordTable({
  title,
  subtitle,
  detailLabel,
  detailValue,
  secondaryLabel,
  secondaryValue,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  detailLabel: string;
  detailValue: ReactNode;
  secondaryLabel?: string;
  secondaryValue?: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <WorkItemTableShell minWidth="min-w-[920px]">
      <WorkItemTableHead>
        <WorkItemTableHeaderCell>Work item</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Summary</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell align="right">Actions</WorkItemTableHeaderCell>
      </WorkItemTableHead>
      <tbody>
        <tr className="border-b">
          <td className="px-3 py-3">
            <div className="font-semibold">{title}</div>
            {subtitle && <div className="mt-0.5 text-xs text-muted-foreground">{subtitle}</div>}
          </td>
          <td className="px-3 py-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {detailLabel}
            </div>
            <div className="mt-1 text-sm font-medium">{detailValue}</div>
            {secondaryLabel && secondaryValue && (
              <div className="mt-2 text-xs text-muted-foreground">
                <span className="font-semibold uppercase tracking-wide">{secondaryLabel}: </span>
                {secondaryValue}
              </div>
            )}
          </td>
          <td className="px-3 py-3">
            <div className="flex flex-wrap justify-end gap-2">{actions}</div>
          </td>
        </tr>
        <tr>
          <td colSpan={3} className="bg-muted/10 px-4 py-4">
            <div className="space-y-4">{children}</div>
          </td>
        </tr>
      </tbody>
    </WorkItemTableShell>
  );
}

function EditActions({
  editing,
  saving,
  label = "New version",
  emphasis = false,
  onEdit,
  onCancel,
}: {
  editing: boolean;
  saving: boolean;
  label?: string;
  emphasis?: boolean;
  onEdit: () => void | Promise<void>;
  onCancel: () => void;
}) {
  if (editing) {
    return (
      <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onCancel}>
        <X className="h-3.5 w-3.5" />
        Cancel
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onEdit}
      className={cn(
        emphasis &&
          "border-amber-300 bg-amber-50 text-amber-950 shadow-sm hover:border-amber-400 hover:bg-amber-100 hover:text-amber-950"
      )}
    >
      <Plus className="h-3.5 w-3.5" />
      {label}
    </Button>
  );
}

function VersionButton({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onToggle}>
      <History className="h-3.5 w-3.5" />
      {open ? "Hide versions" : "Versions"}
    </Button>
  );
}

function WorkItemExportButtons({
  requestId,
  entityType,
  entityId,
}: {
  requestId: string;
  entityType: string;
  entityId: number;
}) {
  const baseHref = `/api/workRequest/${requestId}/workItems/${entityType}/${entityId}/export`;
  return (
    <DownloadFormatDropdown
      pdfHref={`${baseHref}?format=pdf`}
      excelHref={`${baseHref}?format=xlsx`}
    />
  );
}

function DownloadFormatDropdown({
  pdfHref,
  excelHref,
}: {
  pdfHref: string;
  excelHref: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Download className="h-3.5 w-3.5" />
          Download
          <ChevronDown className="h-3.5 w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>File type</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <a href={pdfHref}>
            <Download className="h-4 w-4" />
            PDF
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={excelHref}>
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function formatBytes(n: number) {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function WorkItemVersionPanel({
  requestId,
  entityType,
  entityId,
  onReverted,
  adoUpdatesEnabled,
}: {
  requestId: string;
  entityType: RevisionEntityType;
  entityId: number;
  onReverted: () => void;
  adoUpdatesEnabled: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [revisions, setRevisions] = useState<WorkItemRevisionData[]>([]);
  const [fromVersion, setFromVersion] = useState<number | null>(null);
  const [toVersion, setToVersion] = useState<number | null>(null);
  const [revertingId, setRevertingId] = useState<number | null>(null);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        entityType,
        entityId: String(entityId),
      });
      const response = await fetch(`/api/workRequest/${requestId}/workItemRevisions?${params}`);
      if (!response.ok) throw new Error("Unable to load versions");

      const next = (await response.json()) as WorkItemRevisionData[];
      setRevisions(next);
      const latest = next.at(-1);
      const previous = next.length > 1 ? next.at(-2) : latest;
      setFromVersion((current) => current ?? previous?.version ?? null);
      setToVersion((current) => current ?? latest?.version ?? null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to load versions.");
    } finally {
      setLoading(false);
    }
  }, [entityId, entityType, requestId]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const fromRevision = revisions.find((revision) => revision.version === fromVersion) ?? null;
  const toRevision = revisions.find((revision) => revision.version === toVersion) ?? null;
  const latestVersion = revisions.at(-1)?.version ?? null;
  const isWorkbookRevision = entityType === "upload-promo" || entityType === "coupon-promo-workbook";
  const diffRows = fromRevision && toRevision ? buildSnapshotDiff(fromRevision.snapshot, toRevision.snapshot) : [];

  async function revertToRevision(revision: WorkItemRevisionData) {
    if (revision.version === latestVersion) return;
    const confirmed = window.confirm(
      `Restore this work item to Version ${revision.version}? This creates a new latest version.`
    );
    if (!confirmed) return;

    setRevertingId(revision.id);
    try {
      const response = await fetch(
        `/api/workRequest/${requestId}/workItemRevisions/${revision.id}/revert`,
        { method: "POST" }
      );
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to revert version");
      }

      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      await loadVersions();
      onReverted();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to revert version.");
    } finally {
      setRevertingId(null);
    }
  }

  return (
    <div className="rounded-lg border bg-background shadow-sm">
      <div className="border-b bg-muted/20 px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primaryCol/10 text-primaryCol">
              <History className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-sm font-semibold">Version history</div>
                {!loading && latestVersion && (
                  <span className="rounded-full border border-primaryCol/25 bg-primaryCol/10 px-2 py-0.5 text-xs font-semibold text-primaryCol">
                    Version {latestVersion} current
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
            {isWorkbookRevision
              ? "Compare and download saved workbook versions for this specific promo item."
              : "Compare saved versions for this specific work item."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!fromRevision || fromRevision.version === latestVersion || revertingId !== null}
            onClick={() => fromRevision && revertToRevision(fromRevision)}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {revertingId === fromRevision?.id ? "Restoring..." : "Restore from version"}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="m-4 rounded-md border border-dashed bg-muted/20 px-3 py-4 text-sm text-muted-foreground">
          Loading versions...
        </div>
      ) : revisions.length === 0 ? (
        <div className="m-4 rounded-md border border-dashed bg-muted/20 px-3 py-4 text-sm text-muted-foreground">
          No versions have been recorded for this item yet.
        </div>
      ) : (
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap gap-2">
            {revisions.map((revision) => {
              const selected = revision.version === fromVersion || revision.version === toVersion;
              return (
                <button
                  key={revision.id}
                  type="button"
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    revision.version === latestVersion
                      ? "border-primaryCol/25 bg-primaryCol/10 text-primaryCol"
                      : selected
                      ? "border-foreground/20 bg-muted text-foreground"
                      : "bg-background text-muted-foreground hover:bg-muted"
                  )}
                  onClick={() => setFromVersion(revision.version)}
                >
                  Version {revision.version}
                  {revision.version === latestVersion ? " current" : ""}
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border bg-muted/10 p-3">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Compare versions
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <VersionSelect
                label="From"
                value={fromVersion}
                revisions={revisions}
                onChange={setFromVersion}
              />
              <VersionSelect
                label="To"
                value={toVersion}
                revisions={revisions}
                onChange={setToVersion}
              />
            </div>
          </div>

          {isWorkbookRevision && (
            <div className="grid gap-3 sm:grid-cols-2">
              {fromRevision && (
                <WorkbookRevisionCard
                  requestId={requestId}
                  revision={fromRevision}
                  label="From workbook"
                />
              )}
              {toRevision && (
                <WorkbookRevisionCard
                  requestId={requestId}
                  revision={toRevision}
                  label="To workbook"
                />
              )}
            </div>
          )}

          <div className="overflow-hidden rounded-lg border bg-background">
            <div className="border-b bg-muted/20 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Changed fields
            </div>
            <div className="grid grid-cols-[minmax(120px,1fr)_minmax(120px,1.2fr)_minmax(120px,1.2fr)] border-b bg-muted/50 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <div className="px-3 py-2">Field</div>
              <div className="px-3 py-2">From</div>
              <div className="px-3 py-2">To</div>
            </div>
            {diffRows.length === 0 ? (
              <div className="px-3 py-4 text-sm text-muted-foreground">
                No field changes between these versions.
              </div>
            ) : (
              diffRows.map((row) => (
                <div
                  key={row.path}
                  className="grid grid-cols-[minmax(120px,1fr)_minmax(120px,1.2fr)_minmax(120px,1.2fr)] border-b last:border-b-0 text-sm"
                >
                  <div className="min-w-0 px-3 py-2 font-medium">{formatDiffPath(row.path)}</div>
                  <DiffValue value={row.before} muted={row.type === "added"} />
                  <DiffValue value={row.after} muted={row.type === "removed"} />
                </div>
              ))
            )}
          </div>

        </div>
      )}
    </div>
  );
}

function VersionSelect({
  label,
  value,
  revisions,
  onChange,
}: {
  label: string;
  value: number | null;
  revisions: WorkItemRevisionData[];
  onChange: (value: number) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <select
        value={value ?? ""}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-9 w-full rounded-md border bg-background px-3 text-sm"
      >
        {revisions.map((revision) => (
          <option key={revision.id} value={revision.version}>
            Version {revision.version} - {formatDate(revision.createdAt)}
            {revision.changeReason ? ` - ${revision.changeReason}` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

function WorkbookRevisionCard({
  requestId,
  revision,
  label,
}: {
  requestId: string;
  revision: WorkItemRevisionData;
  label: string;
}) {
  const snapshot = revision.snapshot && typeof revision.snapshot === "object"
    ? (revision.snapshot as Record<string, unknown>)
    : {};
  const fileName = typeof snapshot.fileName === "string" && snapshot.fileName.trim()
    ? snapshot.fileName
    : `Version ${revision.version} workbook`;
  const sizeBytes = typeof snapshot.sizeBytes === "number" ? snapshot.sizeBytes : null;
  const uploadedAt = typeof snapshot.uploadedAt === "string" ? snapshot.uploadedAt : revision.createdAt;

  return (
    <div className="rounded-md border bg-background p-3">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
          <div className="mt-1 truncate text-sm font-medium">{fileName}</div>
        </div>
        <span className="shrink-0 rounded-full border bg-muted px-2 py-0.5 text-xs font-medium">
          Version {revision.version}
        </span>
      </div>
      <div className="mb-3 grid gap-1 text-xs text-muted-foreground">
        {sizeBytes !== null && <span>{formatBytes(sizeBytes)}</span>}
        <span>{formatDate(uploadedAt)}</span>
      </div>
      <a
        href={`/api/workRequest/${requestId}/workItemRevisions/${revision.id}/download`}
        className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted transition-colors"
      >
        <Download className="h-3.5 w-3.5" />
        Download workbook
      </a>
    </div>
  );
}

function DiffValue({ value, muted }: { value: string; muted: boolean }) {
  return (
    <div
      className={cn(
        "min-w-0 whitespace-pre-wrap break-words px-3 py-2",
        muted ? "text-muted-foreground" : "text-foreground"
      )}
    >
      {value || "Empty"}
    </div>
  );
}

function buildSnapshotDiff(before: unknown, after: unknown): DiffRow[] {
  const beforeValues = flattenSnapshot(normalizeSnapshot(before));
  const afterValues = flattenSnapshot(normalizeSnapshot(after));
  const paths = Array.from(new Set([...Object.keys(beforeValues), ...Object.keys(afterValues)])).sort();

  return paths
    .filter((path) => beforeValues[path] !== afterValues[path])
    .map((path) => ({
      path,
      before: beforeValues[path] ?? "",
      after: afterValues[path] ?? "",
      type:
        beforeValues[path] == null
          ? "added"
          : afterValues[path] == null
            ? "removed"
            : "changed",
    }));
}

function normalizeSnapshot(value: unknown): unknown {
  if (Array.isArray(value)) {
    const key = getArrayIdentityKey(value);
    if (key) {
      return Object.fromEntries(
        value
          .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object")
          .map((entry) => [String(entry[key]), normalizeSnapshot(entry)])
      );
    }
    return value.map((entry) => normalizeSnapshot(entry));
  }

  if (value && typeof value === "object") {
    const ignored = new Set([
      "id",
      "createdAt",
      "updatedAt",
      "uploadedAt",
      "storagePath",
      "workRequestId",
      "workRequestItemId",
      "couponId",
      "emailRequestId",
      "skuId",
    ]);
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !ignored.has(key))
        .map(([key, entry]) => [key, normalizeSnapshot(entry)])
    );
  }

  return value;
}

function getArrayIdentityKey(value: unknown[]) {
  const keys = ["culture", "cultureCode", "market", "recommendedSku", "accessorySku", "orderIndex"];
  return keys.find((key) =>
    value.every((entry) => entry && typeof entry === "object" && key in entry)
  );
}

function flattenSnapshot(value: unknown, prefix = "", result: Record<string, string> = {}) {
  if (value == null || typeof value !== "object") {
    result[prefix || "value"] = formatSnapshotPrimitive(value);
    return result;
  }

  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    flattenSnapshot(entry, prefix ? `${prefix}.${key}` : key, result);
  }

  return result;
}

function formatSnapshotPrimitive(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function formatDiffPath(path: string) {
  return path
    .replace(/\./g, " / ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function ChangeReasonField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Change reason
      </span>
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Optional note for version history"
        className="min-h-20"
      />
    </label>
  );
}

function OpenStockEditList({
  items,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  canManageStatuses,
  getStatusRecord,
  onStatusChange,
  confirmLateUpdate,
}: {
  items: OpenStockDTO[];
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  canManageStatuses: boolean;
  getStatusRecord: (entityType: string, entityId: string | number) => WorkItemStatusData | undefined;
  onStatusChange: (input: {
    entityType: string;
    entityId: string | number;
    status: WorkItemLifecycleStatus;
    reason?: string;
  }) => void;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [versionPanelId, setVersionPanelId] = useState<number | null>(null);
  const [expandedSkuIds, setExpandedSkuIds] = useState<Set<number>>(() => new Set());
  const [savingId, setSavingId] = useState<number | null>(null);
  const [form, setForm] = useState<OpenStockVersionForm>({
    sku: "",
    notes: "",
    stamp: "",
    offSaleMessage: "",
    isPdpRequested: false,
    pdpWorkRequest: "",
    recommendedProducts: "",
    accessories: "",
    categorySuggestions: "",
    dietaryNeedFacets: "",
    imageSkusUS: "",
    imageHeroPathUS: "",
    imageGlamourPathsUS: "",
    imageSkusCA: "",
    imageHeroPathCA: "",
    imageGlamourPathsCA: "",
    labelInfoUS: "",
    labelPackagingPathUS: "",
    labelPackagingPathCA: "",
    content: [],
    changeReason: "",
  });

  function toggleExpanded(itemId: number) {
    setExpandedSkuIds((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  function updateField<K extends keyof OpenStockVersionForm>(
    field: K,
    value: OpenStockVersionForm[K]
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateCulture(culture: string, patch: Partial<OpenStockVersionCultureForm>) {
    setForm((current) => ({
      ...current,
      content: current.content.map((entry) =>
        entry.culture === culture ? { ...entry, ...patch } : entry
      ),
    }));
  }

  function addCulture() {
    const existing = new Set(form.content.map((entry) => entry.culture));
    const nextCulture = OPEN_STOCK_CULTURE_OPTIONS.find((culture) => !existing.has(culture));
    if (!nextCulture) return;
    setForm((current) => ({
      ...current,
      content: [...current.content, createOpenStockCultureForm(nextCulture)],
    }));
  }

  function removeCulture(culture: string) {
    setForm((current) => ({
      ...current,
      content:
        current.content.length > 1
          ? current.content.filter((entry) => entry.culture !== culture)
          : current.content,
    }));
  }

  async function save(item: OpenStockDTO) {
    if (!(await confirmLateUpdate())) return;

    setSavingId(item.id);
    try {
      const response = await fetch(`/api/workRequest/${requestId}/openStock/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: form.sku,
          notes: form.notes,
          stamp: form.stamp || null,
          offSaleMessage: form.offSaleMessage || null,
          isPdpRequested: form.isPdpRequested,
          pdpWorkRequest: form.pdpWorkRequest,
          recommendedProducts: form.recommendedProducts.split(",").map((value) => value.trim()).filter(Boolean),
          accessories: form.accessories.split(",").map((value) => value.trim()).filter(Boolean),
          categorySuggestions: form.categorySuggestions,
          dietaryNeedFacets: form.dietaryNeedFacets,
          imageSkusUS: form.imageSkusUS,
          imageHeroPathUS: form.imageHeroPathUS,
          imageGlamourPathsUS: form.imageGlamourPathsUS,
          imageSkusCA: form.imageSkusCA,
          imageHeroPathCA: form.imageHeroPathCA,
          imageGlamourPathsCA: form.imageGlamourPathsCA,
          labelInfoUS: form.labelInfoUS,
          labelPackagingPathUS: form.labelPackagingPathUS,
          labelPackagingPathCA: form.labelPackagingPathCA,
          content: form.content.map((content) => ({
            culture: content.culture,
            productName: content.productName,
            shortDescription: content.shortDescription,
            longDescription: content.longDescription,
            savingsAmount: content.savingsAmount,
            onSaleDate: content.onSaleDate || null,
            offSaleDate: content.offSaleDate || null,
            unitOfMeasureTitle: content.unitOfMeasureTitle,
            unitOfMeasureValue: content.unitOfMeasureValue,
          })),
          changeReason: form.changeReason,
        }),
      });

      if (!response.ok) throw new Error("Unable to update SKU Request");
      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditingId(null);
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update SKU Request.");
    } finally {
      setSavingId(null);
    }
  }

  async function openFullSkuEditor(item: OpenStockDTO) {
    const acknowledged = await confirmLateUpdate();
    if (!acknowledged) return;

    window.location.href =
      `/workItems/openStock/new?requestId=${requestId}&editId=${item.id}` +
      "&lateUpdateAcknowledged=1";
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-background shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1120px] text-sm">
          <thead className="border-b bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-3 text-left" aria-label="Expand row" />
              <th className="px-3 py-3 text-left font-semibold">SKU</th>
              <th className="px-3 py-3 text-left font-semibold">Product title</th>
              <th className="px-3 py-3 text-left font-semibold">Version</th>
              <th className="px-3 py-3 text-left font-semibold">Item status</th>
              <th className="px-3 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((item) => {
              const editing = editingId === item.id;
              const saving = savingId === item.id;
              const expanded = expandedSkuIds.has(item.id);
              const productName = item.content[0]?.productName || "Untitled product";
              const cultures = item.content.map((content) => content.culture);
              const currentVersion = item.currentVersion ?? (item.history?.length ?? 0) + 1;
              const statusRecord = getStatusRecord("open-stock-sku", item.id);
              const lifecycleStatus =
                item.status === "DRAFT"
                  ? "DRAFT"
                  : statusRecord?.status ?? getOpenStockAutoLifecycleStatus(item);
              const recommendedCount = item.recommendedProducts.length;
              const accessoryCount = item.accessories.length;
              const hasImageReference = Boolean(
                item.imageHeroPathUS ||
                  item.imageGlamourPathsUS ||
                  item.imageHeroPathCA ||
                  item.imageGlamourPathsCA
              );

              return (
                <Fragment key={item.id}>
                  <tr className={cn("align-middle transition-colors", expanded && "bg-muted/20")}>
                    <td className="px-3 py-3">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-expanded={expanded}
                        aria-label={`${expanded ? "Collapse" : "Expand"} ${productName}`}
                        onClick={() => toggleExpanded(item.id)}
                      >
                        <ChevronRight
                          className={cn("h-4 w-4 transition-transform", expanded && "rotate-90")}
                        />
                      </Button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-mono font-semibold">{item.sku || "No SKU"}</div>
                    </td>
                    <td className="max-w-[360px] px-3 py-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primaryCol/10 text-primaryCol">
                          <Package className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{productName}</div>
                          <div className="text-xs text-muted-foreground">
                            {recommendedCount} recommended, {accessoryCount} accessories
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className="inline-flex h-6 min-w-9 items-center justify-center rounded-full border bg-background px-2 text-xs font-semibold text-muted-foreground"
                        title={`Version ${currentVersion}`}
                        aria-label={`Version ${currentVersion}`}
                      >
                        v{currentVersion}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <WorkItemLifecycleControl
                        status={lifecycleStatus}
                        canManage={canManageStatuses}
                        onChange={(status, reason) =>
                          onStatusChange({
                            entityType: "open-stock-sku",
                            entityId: item.id,
                            status,
                            reason,
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" asChild>
                          <Link href={`/workItems/openStock/${item.id}`}>
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Link>
                        </Button>
                        <DownloadFormatDropdown
                          pdfHref={`/api/workRequest/${requestId}/openStock/${item.id}/export?format=pdf`}
                          excelHref={`/api/workRequest/${requestId}/openStock/${item.id}/export?format=xlsx`}
                        />
                        <Button type="button" variant="outline" size="sm" asChild>
                          <Link href={`/workItems/openStock/new?requestId=${requestId}&duplicateFrom=${item.id}`}>
                            <Copy className="h-3.5 w-3.5" />
                            Duplicate
                          </Link>
                        </Button>
                        <VersionButton
                          open={versionPanelId === item.id}
                          onToggle={() =>
                            setVersionPanelId((current) => (current === item.id ? null : item.id))
                          }
                        />
                        <EditActions
                          editing={editing}
                          saving={saving}
                          emphasis
                          label={item.status === "DRAFT" ? "Finish draft" : "New version"}
                          onEdit={() => openFullSkuEditor(item)}
                          onCancel={() => setEditingId(null)}
                        />
                      </div>
                    </td>
                  </tr>

                  {expanded && (
                    <tr className="bg-muted/10">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                          <OpenStockSummaryCell
                            label="Markets"
                            value={cultures.length ? cultures.map(formatCultureCode).join(", ") : "None"}
                            className="sm:col-span-2 lg:col-span-1"
                          />
                          <OpenStockSummaryCell label="Recommended" value={`${recommendedCount} SKUs`} />
                          <OpenStockSummaryCell label="Accessories" value={`${accessoryCount} SKUs`} />
                          <OpenStockSummaryCell
                            label="Images"
                            value={hasImageReference ? "Paths provided" : "No paths"}
                          />
                          <OpenStockSummaryCell
                            label="PDP"
                            value={item.isPdpRequested ? "Requested" : "Not requested"}
                          />
                        </div>
                      </td>
                    </tr>
                  )}

                  {versionPanelId === item.id && (
                    <tr>
                      <td colSpan={6} className="border-t bg-background px-4 py-4">
                        <WorkItemVersionPanel
                          requestId={requestId}
                          entityType="open-stock-sku"
                          entityId={item.id}
                          onReverted={onUpdated}
                          adoUpdatesEnabled={adoUpdatesEnabled}
                        />
                      </td>
                    </tr>
                  )}

                  {editing && (
                    <tr>
                      <td colSpan={6} className="border-t bg-muted/10 px-4 py-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-semibold">Create a new version</div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Update any part of this SKU. Saving creates a version snapshot and keeps prior values available for comparison or restore.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <VersionEditorSection
                    title="Core SKU details"
                    description="Fields that apply across every market for this SKU Request."
                  >
                    <div className="grid gap-3 lg:grid-cols-3">
                      <VersionTextField
                        label="SKU Number"
                        value={form.sku}
                        onChange={(value) => updateField("sku", value)}
                      />
                      <VersionSelectField
                        label="Stamp"
                        value={form.stamp}
                        onChange={(value) => updateField("stamp", value)}
                        options={[
                          ["", "None"],
                          ["LIMITED_TIME", "Limited Time"],
                          ["SAVINGS_PACK", "Savings Pack"],
                          ["NEW", "New"],
                          ["WHILE_SUPPLIES_LAST", "While Supplies Last"],
                          ["SPECIAL_OFFER", "Special Offer"],
                          ["BLACK_WEEK", "Black Week"],
                          ["LIMITED_SHELF_LIFE", "Limited Shelf Life"],
                        ]}
                      />
                      <VersionSelectField
                        label="Off Sale Messaging"
                        value={form.offSaleMessage}
                        onChange={(value) => updateField("offSaleMessage", value)}
                        options={[
                          ["", "None"],
                          ["SOLD_OUT", "Sold Out"],
                          ["TEMPORARILY_UNAVAILABLE", "Temporarily Unavailable"],
                        ]}
                      />
                      <VersionTextField
                        label="PDP Build Request"
                        value={form.pdpWorkRequest}
                        onChange={(value) => updateField("pdpWorkRequest", value)}
                        className="lg:col-span-3"
                      />
                      <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border bg-background px-3 py-3 lg:col-span-3">
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Detail Page Requested for this SKU?
                          </span>
                          <span className="mt-1 block text-sm text-muted-foreground">
                            Turn this on when a Detail Page Request will be submitted separately.
                          </span>
                        </span>
                        <Switch
                          checked={form.isPdpRequested}
                          onCheckedChange={(checked) => updateField("isPdpRequested", checked)}
                          className="mt-0.5 shrink-0"
                        />
                      </label>
                    </div>
                  </VersionEditorSection>

                  <VersionEditorSection
                    title="Market content"
                    description="Localized product title, description, pricing, availability, and unit of measure."
                    action={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addCulture}
                        disabled={form.content.length >= OPEN_STOCK_CULTURE_OPTIONS.length}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add market
                      </Button>
                    }
                  >
                    <div className="space-y-3">
                      {form.content.map((content) => (
                        <div key={content.culture} className="rounded-lg border bg-background p-4">
                          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <div className="font-semibold">{formatCultureCode(content.culture)}</div>
                              <p className="text-xs text-muted-foreground">
                                Versioned content for this market.
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="w-fit text-destructive hover:text-destructive"
                              disabled={form.content.length <= 1}
                              onClick={() => removeCulture(content.culture)}
                            >
                              <X className="h-3.5 w-3.5" />
                              Remove market
                            </Button>
                          </div>

                          <div className="grid gap-3 lg:grid-cols-2">
                            <VersionTextField
                              label="Product Title"
                              value={content.productName}
                              onChange={(value) => updateCulture(content.culture, { productName: value })}
                            />
                            <VersionTextField
                              label="Savings Amount"
                              value={content.savingsAmount}
                              onChange={(value) => updateCulture(content.culture, { savingsAmount: value })}
                            />
                            <label className="block text-sm lg:col-span-2">
                              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Short Description
                              </span>
                              <Textarea
                                value={content.shortDescription}
                                onChange={(event) =>
                                  updateCulture(content.culture, { shortDescription: event.target.value })
                                }
                                className="min-h-20"
                              />
                            </label>
                            <div className="lg:col-span-2">
                              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Text Long Description
                              </span>
                              <RichTextEditor
                                value={content.longDescription}
                                onChange={(value) =>
                                  updateCulture(content.culture, { longDescription: value })
                                }
                                placeholder="Product detail copy for this market..."
                              />
                            </div>
                            <VersionTextField
                              label="On Sale Start"
                              type="date"
                              value={content.onSaleDate}
                              onChange={(value) => updateCulture(content.culture, { onSaleDate: value })}
                            />
                            <VersionTextField
                              label="On Sale End"
                              type="date"
                              value={content.offSaleDate}
                              onChange={(value) => updateCulture(content.culture, { offSaleDate: value })}
                            />
                            <VersionTextField
                              label="Unit of Measure Label"
                              value={content.unitOfMeasureTitle}
                              onChange={(value) =>
                                updateCulture(content.culture, { unitOfMeasureTitle: value })
                              }
                            />
                            <VersionTextField
                              label="Unit of Measure Value"
                              value={content.unitOfMeasureValue}
                              onChange={(value) =>
                                updateCulture(content.culture, { unitOfMeasureValue: value })
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </VersionEditorSection>

                  <VersionEditorSection
                    title="Related SKUs"
                    description="Comma-separated SKU lists for PDP recommendations and accessories."
                  >
                    <div className="grid gap-3 lg:grid-cols-2">
                      <VersionTextField
                        label="Recommended SKUs"
                        value={form.recommendedProducts}
                        onChange={(value) => updateField("recommendedProducts", value)}
                        placeholder="116, 6601"
                      />
                      <VersionTextField
                        label="Accessory SKUs"
                        value={form.accessories}
                        onChange={(value) => updateField("accessories", value)}
                        placeholder="6565, 7001"
                      />
                    </div>
                  </VersionEditorSection>

                  <VersionEditorSection
                    title="Production assets"
                    description="Image and label sourcing paths used by the build team."
                  >
                    <div className="grid gap-3 lg:grid-cols-2">
                      <VersionTextField
                        label="US Image SKUs"
                        value={form.imageSkusUS}
                        onChange={(value) => updateField("imageSkusUS", value)}
                      />
                      <VersionTextField
                        label="US Hero Image Path"
                        value={form.imageHeroPathUS}
                        onChange={(value) => updateField("imageHeroPathUS", value)}
                      />
                      <label className="block text-sm lg:col-span-2">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          US Glamour Image Paths
                        </span>
                        <Textarea
                          value={form.imageGlamourPathsUS}
                          onChange={(event) => updateField("imageGlamourPathsUS", event.target.value)}
                          className="min-h-20 font-mono text-xs"
                        />
                      </label>
                      <VersionTextField
                        label="CA Image SKUs"
                        value={form.imageSkusCA}
                        onChange={(value) => updateField("imageSkusCA", value)}
                      />
                      <VersionTextField
                        label="CA Hero Image Path"
                        value={form.imageHeroPathCA}
                        onChange={(value) => updateField("imageHeroPathCA", value)}
                      />
                      <label className="block text-sm lg:col-span-2">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          CA Glamour Image Paths
                        </span>
                        <Textarea
                          value={form.imageGlamourPathsCA}
                          onChange={(event) => updateField("imageGlamourPathsCA", event.target.value)}
                          className="min-h-20 font-mono text-xs"
                        />
                      </label>
                      <VersionTextField
                        label="Label Info"
                        value={form.labelInfoUS}
                        onChange={(value) => updateField("labelInfoUS", value)}
                      />
                      <VersionTextField
                        label="US Label Packaging Path"
                        value={form.labelPackagingPathUS}
                        onChange={(value) => updateField("labelPackagingPathUS", value)}
                      />
                      <VersionTextField
                        label="CA Label Packaging Path"
                        value={form.labelPackagingPathCA}
                        onChange={(value) => updateField("labelPackagingPathCA", value)}
                      />
                    </div>
                  </VersionEditorSection>

                  <VersionEditorSection
                    title="Version notes"
                    description="Notes are part of the SKU content. Change reason explains why this version was created."
                  >
                    <label className="block text-sm">
                      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Notes
                      </span>
                      <Textarea
                        value={form.notes}
                        onChange={(event) => updateField("notes", event.target.value)}
                        className="min-h-24"
                      />
                    </label>
                    <div className="mt-3">
                      <ChangeReasonField
                        value={form.changeReason}
                        onChange={(value) => updateField("changeReason", value)}
                      />
                    </div>
                  </VersionEditorSection>

                  <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted-foreground">
                      Saving creates version {currentVersion + 1} for this SKU Request.
                    </p>
                    <Button
                      type="button"
                      className="bg-primaryCol text-white"
                      disabled={saving}
                      onClick={() => save(item)}
                    >
                      Save new version
                    </Button>
                  </div>
                </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VersionEditorSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border bg-card px-4 py-4">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h5 className="text-sm font-semibold">{title}</h5>
          {description && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function VersionTextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={cn("block text-sm", className)}>
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <Input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function VersionSelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-md border bg-background px-3 text-sm"
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue || "empty"} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

function createOpenStockCultureForm(culture: string): OpenStockVersionCultureForm {
  return {
    culture,
    productName: "",
    shortDescription: "",
    longDescription: "",
    savingsAmount: "",
    onSaleDate: "",
    offSaleDate: "",
    unitOfMeasureTitle: "",
    unitOfMeasureValue: "",
  };
}

function OpenStockSummaryCell({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-md border bg-background px-3 py-2.5", className)}>
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={cn("mt-1 truncate text-sm font-medium", mono && "font-mono")}>{value}</div>
    </div>
  );
}

function formatCultureCode(value: string) {
  const hyphenated = value.replace(/^([a-z]{2})([A-Z]{2})$/, (_, language, region) =>
    `${language}-${region}`
  );
  return CULTURE_LABELS[hyphenated as CultureCode] ?? value;
}

function commaListToArray(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function communicationMarketLabels(markets: string[]) {
  return COMMUNICATION_MARKETS.filter((item) => markets.includes(item.market))
    .map((item) => item.label)
    .join(", ");
}

function communicationLanguageLabels(cultures: string[]) {
  return COMMUNICATION_MARKETS.reduce<Array<{ code: string; label: string }>>((items, item) => {
    items.push(...item.cultures);
    return items;
  }, [])
    .filter((culture) => cultures.includes(culture.code))
    .map((culture) => culture.label)
    .join(", ");
}

function CouponsTable({
  coupons,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  confirmLateUpdate,
}: {
  coupons: CouponData[];
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [versionPanelId, setVersionPanelId] = useState<number | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [form, setForm] = useState({ couponCode: "", changeReason: "" });

  function startEdit(coupon: CouponData) {
    setEditingId(coupon.id);
    setForm({ couponCode: coupon.couponCode, changeReason: "" });
  }

  async function save(coupon: CouponData) {
    if (!(await confirmLateUpdate())) return;

    setSavingId(coupon.id);
    try {
      const response = await fetch(`/api/workRequest/${requestId}/coupons/${coupon.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: form.couponCode,
          cultures: coupon.cultures,
          markets: coupon.markets,
          changeReason: form.changeReason,
        }),
      });

      if (!response.ok) throw new Error("Unable to update coupon");
      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditingId(null);
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update coupon.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <WorkItemTableShell>
        <WorkItemTableHead>
          <WorkItemTableHeaderCell>Coupon code</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell>Cultures</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell>Markets</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell>Created</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell align="right">Actions</WorkItemTableHeaderCell>
        </WorkItemTableHead>
        <tbody>
          {coupons.map((c) => (
            <Fragment key={c.id}>
              <tr className="border-b last:border-b-0">
                <td className="p-3 font-mono font-medium">{c.couponCode}</td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1">
                    {c.cultures.map((cu) => (
                      <span key={cu.cultureCode} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                        {cu.cultureCode}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1">
                    {c.markets.map((m) => (
                      <span key={m.market} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                        <FlagLabel flag={getMarketFlag(m.market)}>
                          {MARKET_LABELS[m.market] ?? m.market}
                        </FlagLabel>
                        {m.savings && <span className="ml-1 text-muted-foreground">{m.currency}{m.savings}</span>}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="p-3 text-muted-foreground text-xs">{formatDate(c.createdAt)}</td>
                <td className="p-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    <WorkItemExportButtons requestId={requestId} entityType="coupon-promo" entityId={c.id} />
                    <VersionButton
                      open={versionPanelId === c.id}
                      onToggle={() => setVersionPanelId((current) => (current === c.id ? null : c.id))}
                    />
                    <EditActions
                      editing={editingId === c.id}
                      saving={savingId === c.id}
                      onEdit={() => startEdit(c)}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                </td>
              </tr>
              {versionPanelId === c.id && (
                <tr className="border-t bg-muted/10">
                  <td colSpan={5} className="p-3">
                    <WorkItemVersionPanel
                      requestId={requestId}
                      entityType="coupon-promo"
                      entityId={c.id}
                      onReverted={onUpdated}
                      adoUpdatesEnabled={adoUpdatesEnabled}
                    />
                  </td>
                </tr>
              )}
              {editingId === c.id && (
                <tr className="border-t bg-muted/20">
                  <td colSpan={5} className="p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Coupon Code
                        </span>
                        <Input value={form.couponCode} onChange={(event) => setForm((current) => ({ ...current, couponCode: event.target.value }))} />
                      </label>
                      <div className="sm:col-span-2">
                        <ChangeReasonField value={form.changeReason} onChange={(value) => setForm((current) => ({ ...current, changeReason: value }))} />
                      </div>
                      <div className="sm:col-span-2">
                        <Button type="button" className="bg-primaryCol text-white" disabled={savingId === c.id} onClick={() => save(c)}>
                          Save version
                        </Button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
    </WorkItemTableShell>
  );
}

// ── Promo uploads table ───────────────────────────────────────────

function WorkbookUploadsTable({
  uploads,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  entityType,
  kindLabel,
  confirmLateUpdate,
}: {
  uploads: PromoUpload[];
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  entityType: Extract<RevisionEntityType, "upload-promo" | "coupon-promo-workbook">;
  kindLabel: string;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [versionPanelId, setVersionPanelId] = useState<number | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const replacementFileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    fileName: "",
    kind: "INCREMENTAL_PROMO",
    changeReason: "",
  });

  function startEdit(upload: PromoUpload) {
    setEditingId(upload.id);
    setForm({
      fileName: upload.fileName,
      kind: upload.kind,
      changeReason: "",
    });
    if (replacementFileRef.current) replacementFileRef.current.value = "";
  }

  async function save(upload: PromoUpload) {
    if (!(await confirmLateUpdate())) return;

    setSavingId(upload.id);
    try {
      const body = new FormData();
      body.append("fileName", form.fileName);
      body.append("kind", form.kind);
      body.append("changeReason", form.changeReason);

      const replacementFile = replacementFileRef.current?.files?.[0] ?? null;
      if (replacementFile) body.append("file", replacementFile);

      const response = await fetch(`/api/workRequest/${requestId}/promotions/${upload.id}`, {
        method: "PUT",
        body,
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to update upload");
      }
      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditingId(null);
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update upload.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <WorkItemTableShell>
        <WorkItemTableHead>
          <WorkItemTableHeaderCell>Latest workbook</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell>Size</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell>Latest upload</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell>Download</WorkItemTableHeaderCell>
          <WorkItemTableHeaderCell align="right">Actions</WorkItemTableHeaderCell>
        </WorkItemTableHead>
        <tbody>
          {uploads.map((u) => (
            <Fragment key={u.id}>
              <tr className="border-b last:border-b-0">
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="font-medium">{u.fileName}</span>
                  </div>
                </td>
                <td className="p-3 text-muted-foreground text-xs">{formatBytes(u.sizeBytes)}</td>
                <td className="p-3 text-muted-foreground text-xs">{formatDate(u.uploadedAt)}</td>
                <td className="p-3">
                  <a
                    href={`/api/workRequest/${requestId}/promotions/${u.id}/download`}
                    className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download latest
                  </a>
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    <WorkItemExportButtons requestId={requestId} entityType={entityType} entityId={u.id} />
                    <VersionButton
                      open={versionPanelId === u.id}
                      onToggle={() => setVersionPanelId((current) => (current === u.id ? null : u.id))}
                    />
                    <EditActions
                      editing={editingId === u.id}
                      saving={savingId === u.id}
                      onEdit={() => startEdit(u)}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                </td>
              </tr>
              {versionPanelId === u.id && (
                <tr className="border-t bg-muted/10">
                  <td colSpan={5} className="p-3">
                    <WorkItemVersionPanel
                      requestId={requestId}
                      entityType={entityType}
                      entityId={u.id}
                      onReverted={onUpdated}
                      adoUpdatesEnabled={adoUpdatesEnabled}
                    />
                  </td>
                </tr>
              )}
              {editingId === u.id && (
                <tr className="border-t bg-muted/20">
                  <td colSpan={5} className="p-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Current File Name
                        </span>
                        <Input value={form.fileName} onChange={(event) => setForm((current) => ({ ...current, fileName: event.target.value }))} />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Workbook Type
                        </span>
                        <select value={form.kind} onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value }))} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
                          <option value={form.kind}>{kindLabel}</option>
                        </select>
                      </label>
                      <label className="block text-sm sm:col-span-2">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Replacement Workbook
                        </span>
                        <input
                          ref={replacementFileRef}
                          type="file"
                          accept=".xlsx,.xls,.xlsm"
                          className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
                        />
                        <span className="mt-1.5 block text-xs text-muted-foreground">
                          Optional. Choose the updated promo workbook to save it as the next version.
                        </span>
                      </label>
                      <div className="sm:col-span-2">
                        <ChangeReasonField value={form.changeReason} onChange={(value) => setForm((current) => ({ ...current, changeReason: value }))} />
                      </div>
                      <div className="sm:col-span-2">
                        <Button type="button" className="bg-primaryCol text-white" disabled={savingId === u.id} onClick={() => save(u)}>
                          Save workbook version
                        </Button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
    </WorkItemTableShell>
  );
}

// ── Email request display ─────────────────────────────────────────

function GrowUpdatesTable({
  items,
  requestId,
  canRemove,
  onRemove,
}: {
  items: GrowUpdateSummary[];
  requestId: string;
  canRemove: boolean;
  onRemove: (id: number) => void;
}) {
  return (
    <WorkItemTableShell minWidth="min-w-[760px]">
      <WorkItemTableHead>
        <WorkItemTableHeaderCell>Update</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Slots</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Updated</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell align="right">Actions</WorkItemTableHeaderCell>
      </WorkItemTableHead>
      <tbody>
        {items.map((grow) => (
          <tr key={grow.id} className="border-b last:border-b-0">
            <td className="px-3 py-3">
              <div className="font-semibold">GROW Update #{grow.id}</div>
              <div className="text-xs text-muted-foreground">
                Created {formatDate(grow.createdAt)}
              </div>
            </td>
            <td className="px-3 py-3">
              <span className="inline-flex items-center rounded-full border bg-background px-2.5 py-1 text-xs font-medium">
                {grow.filledCount}/{grow.bannerCount} filled
              </span>
            </td>
            <td className="px-3 py-3 text-xs text-muted-foreground">
              {formatDate(grow.updatedAt)}
            </td>
            <td className="px-3 py-3">
              <div className="flex flex-wrap justify-end gap-2">
                <WorkItemExportButtons requestId={requestId} entityType="grow-update" entityId={grow.id} />
                <Button asChild variant="outline" size="sm">
                  <Link href={`/workItems/growUpdate/${grow.id}?requestId=${requestId}`}>
                    Open editor
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
                {canRemove && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => onRemove(grow.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove draft
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </WorkItemTableShell>
  );
}

const EMAIL_SEND_LIST_OPTIONS: string[] = [];
const EMAIL_SEND_LIST_DATALIST_ID = "email-request-send-list-options";

function EmailRequestCard({
  email,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  confirmLateUpdate,
}: {
  email: EmailRequestData;
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editing, setEditing] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const sendListFileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    emailName: email.emailName,
    subject: email.subject,
    sendDateYMD: email.sendDate ? email.sendDate.slice(0, 10) : "",
    requestorName: email.requestorName ?? "",
    preheader: email.preheader ?? "",
    bodyCopy: email.bodyCopy ?? "",
    deptBilled: email.deptBilled ?? "",
    sendList: email.sendList ?? "",
    sendFrom: email.sendFrom ?? "",
    sendFromSelection: getEmailSendFromSelection(email.sendFrom),
    sendBasedOnCustomerPreferences: email.sendBasedOnCustomerPreferences,
    markets: email.markets.map((market) => market.market).join(", "),
    cultures: email.cultures.map((culture) => culture.cultureCode).join(", "),
    assets: email.assets.map((asset) => `${asset.imagePath ?? ""}|${asset.linkTo ?? ""}`).join("\n"),
    changeReason: "",
  });

  function resetForm() {
    setForm({
      emailName: email.emailName,
      subject: email.subject,
      sendDateYMD: email.sendDate ? email.sendDate.slice(0, 10) : "",
      requestorName: email.requestorName ?? "",
      preheader: email.preheader ?? "",
      bodyCopy: email.bodyCopy ?? "",
      deptBilled: email.deptBilled ?? "",
      sendList: email.sendList ?? "",
      sendFrom: email.sendFrom ?? "",
      sendFromSelection: getEmailSendFromSelection(email.sendFrom),
      sendBasedOnCustomerPreferences: email.sendBasedOnCustomerPreferences,
      markets: email.markets.map((market) => market.market).join(", "),
      cultures: email.cultures.map((culture) => culture.cultureCode).join(", "),
      assets: email.assets.map((asset) => `${asset.imagePath ?? ""}|${asset.linkTo ?? ""}`).join("\n"),
      changeReason: "",
    });
  }

  async function save() {
    if (!(await confirmLateUpdate())) return;

    setSaving(true);
    try {
      const body = new FormData();
      body.append("emailName", form.emailName);
      body.append("subject", form.subject);
      body.append("sendDateYMD", form.sendDateYMD);
      body.append("requestorName", form.requestorName);
      body.append("preheader", form.preheader);
      body.append("bodyCopy", form.bodyCopy);
      body.append("deptBilled", form.deptBilled);
      body.append("sendList", form.sendList);
      body.append("sendFrom", form.sendFrom);
      body.append("sendBasedOnCustomerPreferences", String(form.sendBasedOnCustomerPreferences));
      body.append("markets", JSON.stringify(form.markets.split(",").map((value) => value.trim()).filter(Boolean)));
      body.append("cultures", JSON.stringify(form.cultures.split(",").map((value) => value.trim()).filter(Boolean)));
      body.append(
        "assets",
        JSON.stringify(
          form.assets
            .split("\n")
            .map((line) => {
              const [imagePath = "", linkTo = ""] = line.split("|");
              return { imagePath: imagePath.trim(), linkTo: linkTo.trim() };
            })
            .filter((asset) => asset.imagePath || asset.linkTo)
        )
      );
      body.append("changeReason", form.changeReason);
      Array.from(sendListFileRef.current?.files ?? []).forEach((file) =>
        body.append("sendListFiles", file)
      );

      const response = await fetch(`/api/workRequest/${requestId}/emailRequest`, {
        method: "PUT",
        body,
      });

      if (!response.ok) throw new Error("Unable to update email request form");
      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditing(false);
      if (sendListFileRef.current) sendListFileRef.current.value = "";
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update email request form.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkItemSingleRecordTable
      title={email.emailName}
      subtitle="Versioned updates enabled"
      detailLabel="Subject"
      detailValue={email.subject}
      secondaryLabel={email.sendDate ? "Send date" : undefined}
      secondaryValue={email.sendDate ? formatDate(email.sendDate) : undefined}
      actions={
        <>
          <WorkItemExportButtons requestId={requestId} entityType="email-campaign" entityId={email.id} />
          <VersionButton
            open={versionsOpen}
            onToggle={() => setVersionsOpen((current) => !current)}
          />
          <EditActions
            editing={editing}
            saving={saving}
            onEdit={() => {
              resetForm();
              setEditing(true);
            }}
            onCancel={() => setEditing(false)}
          />
        </>
      }
    >

      {versionsOpen && (
        <WorkItemVersionPanel
          requestId={requestId}
          entityType="email-campaign"
          entityId={email.id}
          onReverted={onUpdated}
          adoUpdatesEnabled={adoUpdatesEnabled}
        />
      )}

      {editing && (
        <div className="rounded-md border bg-background p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Email Name
              </span>
              <Input value={form.emailName} onChange={(event) => setForm((current) => ({ ...current, emailName: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Send Date
              </span>
              <Input type="date" value={form.sendDateYMD} onChange={(event) => setForm((current) => ({ ...current, sendDateYMD: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Requestor&apos;s Name
              </span>
              <Input value={form.requestorName} onChange={(event) => setForm((current) => ({ ...current, requestorName: event.target.value }))} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Subject Line
              </span>
              <Input value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} />
            </label>
            <label className="flex items-start gap-3 rounded-md border bg-muted/20 p-3 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={form.sendBasedOnCustomerPreferences}
                onChange={(event) => setForm((current) => ({ ...current, sendBasedOnCustomerPreferences: event.target.checked }))}
                className="mt-1 size-4 accent-primary"
              />
              <span>
                <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Send based on customer preferences
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Audience or send timing depends on customer opt-in, profile, or communication preferences.
                </span>
              </span>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Department Billed
              </span>
              <Input value={form.deptBilled} onChange={(event) => setForm((current) => ({ ...current, deptBilled: event.target.value }))} />
            </label>
            <div className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Send From
              </span>
              <Select
                value={form.sendFromSelection}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    sendFromSelection: value,
                    sendFrom: value === CUSTOM_EMAIL_SEND_FROM ? "" : value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a sender..." />
                </SelectTrigger>
                <SelectContent>
                  {EMAIL_SEND_FROM_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_EMAIL_SEND_FROM}>Custom sender...</SelectItem>
                </SelectContent>
              </Select>
              {form.sendFromSelection === CUSTOM_EMAIL_SEND_FROM && (
                <Input
                  value={form.sendFrom}
                  onChange={(event) => setForm((current) => ({ ...current, sendFrom: event.target.value }))}
                  placeholder="Enter a custom sender name"
                  className="mt-2"
                />
              )}
            </div>
            <div className="sm:col-span-2">
              <MarketLanguageSelector
                markets={["MX"]}
                cultures={["es-MX"]}
                availableMarkets={["MX"]}
                lockedMarkets={["MX"]}
                description="MX WhatsApp requests are locked to Mexico for now. Additional markets can be added later if this request type expands."
                onChange={({ markets, cultures }) =>
                  setForm((current) => ({
                    ...current,
                    markets: markets.join(", "),
                    cultures: cultures.join(", "),
                  }))
                }
              />
            </div>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Send List
              </span>
              <Input
                list={EMAIL_SEND_LIST_DATALIST_ID}
                value={form.sendList}
                onChange={(event) => setForm((current) => ({ ...current, sendList: event.target.value }))}
                placeholder="Search or enter a send list"
              />
              <datalist id={EMAIL_SEND_LIST_DATALIST_ID}>
                {EMAIL_SEND_LIST_OPTIONS.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Targeted Send List Upload
              </span>
              <input
                ref={sendListFileRef}
                type="file"
                multiple
                accept=".csv,.xlsx,.xls,.doc,.docx,.pdf,.txt"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
              />
              <span className="mt-1.5 block text-xs text-muted-foreground">
                Optional. Existing uploaded send-list documents stay attached; new files are added to this version.
              </span>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Pre-header
              </span>
              <Textarea value={form.preheader} onChange={(event) => setForm((current) => ({ ...current, preheader: event.target.value }))} />
            </label>
            <div className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Body Copy
              </span>
              <RichTextEditor
                value={form.bodyCopy}
                onChange={(value) => setForm((current) => ({ ...current, bodyCopy: value }))}
                placeholder="Main body text, links, images, and formatting"
              />
            </div>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Assets
              </span>
              <Textarea value={form.assets} onChange={(event) => setForm((current) => ({ ...current, assets: event.target.value }))} placeholder="image path | link URL, one asset per line" className="min-h-24 font-mono text-xs" />
            </label>
            <div className="sm:col-span-2">
              <ChangeReasonField value={form.changeReason} onChange={(value) => setForm((current) => ({ ...current, changeReason: value }))} />
            </div>
            <div className="sm:col-span-2">
              <Button type="button" className="bg-primaryCol text-white" disabled={saving} onClick={save}>
                Save version
              </Button>
            </div>
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
        <DetailField label="Email Name" value={email.emailName} />
        <DetailField label="Subject Line" value={email.subject} />
        {email.sendDate && <DetailField label="Send Date" value={formatDate(email.sendDate)} />}
        {email.requestorName && <DetailField label="Requestor" value={email.requestorName} />}
        {email.deptBilled && <DetailField label="Department Billed" value={email.deptBilled} />}
        {email.sendList && <DetailField label="Send List" value={email.sendList} />}
        {email.sendFrom && <DetailField label="Send From" value={email.sendFrom} />}
        {email.sendBasedOnCustomerPreferences && (
          <DetailField label="Audience Rule" value="Send based on customer preferences" />
        )}
      </dl>

      {(email.markets.length > 0 || email.cultures.length > 0) && (
        <div className="border-t pt-3">
          <dt className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Markets &amp; Languages
          </dt>
          <MarketLanguageSummary
            markets={email.markets.map((market) => market.market)}
            cultures={email.cultures.map((culture) => culture.cultureCode)}
          />
        </div>
      )}

      {email.preheader && (
        <div className="pt-3 border-t">
          <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Pre-header</dt>
          <dd className="text-sm">{email.preheader}</dd>
        </div>
      )}

      {email.bodyCopy && (
        <div className="pt-3 border-t">
          <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Body Copy</dt>
          <RichTextDisplay html={email.bodyCopy} />
        </div>
      )}

      {email.sendListAttachments.length > 0 && (
        <div className="pt-3 border-t">
          <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
            Targeted Send List Documents
          </dt>
          <div className="flex flex-col gap-2">
            {email.sendListAttachments.map((attachment) => (
              <a
                key={attachment.id}
                href={`/api/workRequest/${requestId}/emailRequest/sendListAttachments/${attachment.id}/download`}
                className="flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2 text-sm transition-colors hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{attachment.fileName}</span>
                  <span className="text-xs text-muted-foreground">
                    Uploaded {formatDate(attachment.uploadedAt)}
                  </span>
                </span>
                <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            ))}
          </div>
        </div>
      )}

      {email.assets.length > 0 && (
        <div className="pt-3 border-t">
          <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Assets</dt>
          <div className="overflow-hidden rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-2 text-left font-medium text-muted-foreground">Image Path</th>
                  <th className="p-2 text-left font-medium text-muted-foreground">Link To</th>
                </tr>
              </thead>
              <tbody>
                {email.assets.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="p-2 font-mono">{a.imagePath || "—"}</td>
                    <td className="p-2">
                      {a.linkTo
                        ? <a href={a.linkTo} className="text-primaryCol hover:underline break-all">{a.linkTo}</a>
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </WorkItemSingleRecordTable>
  );
}

// ── Work item type picker (wizard empty state) ────────────────────

const SMS_SEND_LIST_OPTIONS: string[] = [];
const SMS_SEND_LIST_DATALIST_ID = "sms-notification-send-list-options";
const SMS_BODY_LIMIT = 160;

function SmsNotificationCard({
  sms,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  confirmLateUpdate,
}: {
  sms: SmsNotificationData;
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editing, setEditing] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const sendListFileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    campaignName: sms.campaignName,
    deliveryMethod: sms.deliveryMethod ?? "SMS",
    sendDate: sms.sendDate ? sms.sendDate.slice(0, 16) : "",
    requestorName: sms.requestorName ?? "",
    sendList: sms.sendList ?? "",
    title: sms.title ?? "",
    subtitle: sms.subtitle ?? "",
    bodyCopy: sms.bodyCopy,
    ctaLink: sms.ctaLink ?? "",
    pushTitle: sms.pushTitle ?? "",
    pushSubtitle: sms.pushSubtitle ?? "",
    pushBodyCopy: sms.pushBodyCopy ?? "",
    pushCtaLink: sms.pushCtaLink ?? "",
    markets: sms.markets.map((market) => market.market).join(", "),
    cultures: sms.cultures.map((culture) => culture.cultureCode).join(", "),
    messageVariants: sms.messageVariants.map((variant) => ({
      market: variant.market,
      title: variant.title ?? "",
      subtitle: variant.subtitle ?? "",
      bodyCopy: variant.bodyCopy,
      ctaLink: variant.ctaLink ?? "",
      pushTitle: variant.pushTitle ?? "",
      pushSubtitle: variant.pushSubtitle ?? "",
      pushBodyCopy: variant.pushBodyCopy ?? "",
      pushCtaLink: variant.pushCtaLink ?? "",
    })),
    changeReason: "",
  });

  const charactersRemaining = SMS_BODY_LIMIT - form.bodyCopy.length;

  const needsSms = form.deliveryMethod !== "PUSH";
  const needsPush = form.deliveryMethod !== "SMS";
  const pushCharactersRemaining = SMS_BODY_LIMIT - form.pushBodyCopy.length;

  function setVariantField(
    market: string,
    field: "title" | "subtitle" | "bodyCopy" | "ctaLink" | "pushTitle" | "pushSubtitle" | "pushBodyCopy" | "pushCtaLink",
    value: string
  ) {
    setForm((current) => ({
      ...current,
      messageVariants: current.messageVariants.map((variant) =>
        variant.market === market ? { ...variant, [field]: value } : variant
      ),
    }));
  }

  function resetForm() {
    setForm({
      campaignName: sms.campaignName,
      deliveryMethod: sms.deliveryMethod ?? "SMS",
      sendDate: sms.sendDate ? sms.sendDate.slice(0, 16) : "",
      requestorName: sms.requestorName ?? "",
      sendList: sms.sendList ?? "",
      title: sms.title ?? "",
      subtitle: sms.subtitle ?? "",
      bodyCopy: sms.bodyCopy,
      ctaLink: sms.ctaLink ?? "",
      pushTitle: sms.pushTitle ?? "",
      pushSubtitle: sms.pushSubtitle ?? "",
      pushBodyCopy: sms.pushBodyCopy ?? "",
      pushCtaLink: sms.pushCtaLink ?? "",
      markets: sms.markets.map((market) => market.market).join(", "),
      cultures: sms.cultures.map((culture) => culture.cultureCode).join(", "),
      messageVariants: sms.messageVariants.map((variant) => ({
        market: variant.market,
        title: variant.title ?? "",
        subtitle: variant.subtitle ?? "",
        bodyCopy: variant.bodyCopy,
        ctaLink: variant.ctaLink ?? "",
        pushTitle: variant.pushTitle ?? "",
        pushSubtitle: variant.pushSubtitle ?? "",
        pushBodyCopy: variant.pushBodyCopy ?? "",
        pushCtaLink: variant.pushCtaLink ?? "",
      })),
      changeReason: "",
    });
  }

  async function save() {
    if ((needsSms && !form.bodyCopy.trim()) || (needsPush && !form.pushBodyCopy.trim())) {
      toast.error(`Complete the ${needsSms && needsPush ? "SMS and push" : needsSms ? "SMS" : "push"} body copy before saving.`);
      return;
    }
    if ((needsSms && form.bodyCopy.length > SMS_BODY_LIMIT) || (needsPush && form.pushBodyCopy.length > SMS_BODY_LIMIT)) {
      toast.error(`Message copy must be ${SMS_BODY_LIMIT} characters or fewer.`);
      return;
    }
    const overLimitVariant = form.messageVariants.find((variant) =>
      (needsSms && variant.bodyCopy.length > SMS_BODY_LIMIT) ||
      (needsPush && variant.pushBodyCopy.length > SMS_BODY_LIMIT)
    );
    if (overLimitVariant) {
      toast.error(`${MARKET_LABELS[overLimitVariant.market] ?? overLimitVariant.market} message copy must be ${SMS_BODY_LIMIT} characters or fewer.`);
      return;
    }

    if (!(await confirmLateUpdate())) return;

    setSaving(true);
    try {
      const body = new FormData();
      body.append("campaignName", form.campaignName);
      body.append("deliveryMethod", form.deliveryMethod);
      body.append("sendDate", form.sendDate);
      body.append("requestorName", form.requestorName);
      body.append("sendList", form.sendList);
      body.append("title", form.title);
      body.append("subtitle", form.subtitle);
      body.append("bodyCopy", form.bodyCopy);
      body.append("ctaLink", form.ctaLink);
      body.append("pushTitle", form.pushTitle);
      body.append("pushSubtitle", form.pushSubtitle);
      body.append("pushBodyCopy", form.pushBodyCopy);
      body.append("pushCtaLink", form.pushCtaLink);
      body.append("markets", JSON.stringify(form.markets.split(",").map((value) => value.trim()).filter(Boolean)));
      body.append("cultures", JSON.stringify(form.cultures.split(",").map((value) => value.trim()).filter(Boolean)));
      body.append("messageVariants", JSON.stringify(
        form.messageVariants
          .filter((variant) => variant.market && ((needsSms && variant.bodyCopy.trim()) || (needsPush && variant.pushBodyCopy.trim())))
          .map((variant) => ({
            market: variant.market,
            title: variant.title.trim() || null,
            subtitle: variant.subtitle.trim() || null,
            bodyCopy: variant.bodyCopy.trim(),
            ctaLink: variant.ctaLink.trim() || null,
            pushTitle: variant.pushTitle.trim() || null,
            pushSubtitle: variant.pushSubtitle.trim() || null,
            pushBodyCopy: variant.pushBodyCopy.trim(),
            pushCtaLink: variant.pushCtaLink.trim() || null,
          }))
      ));
      body.append("changeReason", form.changeReason);
      Array.from(sendListFileRef.current?.files ?? []).forEach((file) =>
        body.append("sendListFiles", file)
      );

      const response = await fetch(`/api/workRequest/${requestId}/smsNotification`, {
        method: "PUT",
        body,
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          typeof result?.error === "string"
            ? result.error
            : "Unable to update SMS / Push Campaign"
        );
      }

      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditing(false);
      if (sendListFileRef.current) sendListFileRef.current.value = "";
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update SMS / Push Campaign.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkItemSingleRecordTable
      title={sms.campaignName}
      subtitle={`${sms.deliveryMethod === "PUSH" ? "Push" : sms.deliveryMethod === "SMS_AND_PUSH" ? "SMS and push" : sms.deliveryMethod === "PUSH_SMS_FALLBACK" ? "Push with SMS fallback" : "SMS"} campaign`}
      detailLabel="Send list"
      detailValue={sms.sendList || "Not specified"}
      secondaryLabel={sms.sendDate ? "Send date" : undefined}
      secondaryValue={sms.sendDate ? formatDateTime(sms.sendDate) : undefined}
      actions={
        <>
          <WorkItemExportButtons requestId={requestId} entityType="sms-notification" entityId={sms.id} />
          <VersionButton open={versionsOpen} onToggle={() => setVersionsOpen((current) => !current)} />
          <EditActions
            editing={editing}
            saving={saving}
            onEdit={() => {
              resetForm();
              setEditing(true);
            }}
            onCancel={() => setEditing(false)}
          />
        </>
      }
    >

      {versionsOpen && (
        <WorkItemVersionPanel
          requestId={requestId}
          entityType="sms-notification"
          entityId={sms.id}
          onReverted={onUpdated}
          adoUpdatesEnabled={adoUpdatesEnabled}
        />
      )}

      {editing && (
        <div className="rounded-md border bg-background p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Campaign Name</span>
              <Input value={form.campaignName} onChange={(event) => setForm((current) => ({ ...current, campaignName: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Send Date / Time</span>
              <Input type="datetime-local" value={form.sendDate} onChange={(event) => setForm((current) => ({ ...current, sendDate: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Requestor&apos;s Name</span>
              <Input value={form.requestorName} onChange={(event) => setForm((current) => ({ ...current, requestorName: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Delivery Method</span>
              <select value={form.deliveryMethod} onChange={(event) => setForm((current) => ({ ...current, deliveryMethod: event.target.value }))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="SMS">SMS only</option>
                <option value="PUSH">Push only</option>
                <option value="PUSH_SMS_FALLBACK">Push with SMS fallback</option>
                <option value="SMS_AND_PUSH">SMS and push</option>
              </select>
            </label>
            <div className="sm:col-span-2">
              <MarketLanguageSelector
                markets={commaListToArray(form.markets)}
                cultures={commaListToArray(form.cultures)}
                compact
                onChange={({ markets, cultures }) =>
                  setForm((current) => {
                    const nextVariants = markets.map((market) => {
                      const existing = current.messageVariants.find((variant) => variant.market === market);
                      return existing ?? { market, title: "", subtitle: "", bodyCopy: "", ctaLink: "", pushTitle: "", pushSubtitle: "", pushBodyCopy: "", pushCtaLink: "" };
                    });
                    return {
                      ...current,
                      markets: markets.join(", "),
                      cultures: cultures.join(", "),
                      messageVariants: nextVariants,
                    };
                  })
                }
              />
            </div>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Send List</span>
              <Input
                list={SMS_SEND_LIST_DATALIST_ID}
                value={form.sendList}
                onChange={(event) => setForm((current) => ({ ...current, sendList: event.target.value }))}
                placeholder="Search or enter a send list"
              />
              <datalist id={SMS_SEND_LIST_DATALIST_ID}>
                {SMS_SEND_LIST_OPTIONS.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Targeted Send List Upload</span>
              <input
                ref={sendListFileRef}
                type="file"
                multiple
                accept=".csv,.xlsx,.xls,.doc,.docx,.pdf,.txt"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
              />
              <span className="mt-1.5 block text-xs text-muted-foreground">
                Optional. Existing uploaded send-list documents stay attached; new files are added to this version.
              </span>
            </label>
            {needsSms && <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Title</span>
              <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
            </label>}
            {needsSms && <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Subtitle</span>
              <Input value={form.subtitle} onChange={(event) => setForm((current) => ({ ...current, subtitle: event.target.value }))} />
            </label>}
            {needsSms && <label className="block text-sm sm:col-span-2">
              <span className="mb-1 flex items-center justify-between gap-3">
                <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Body Copy</span>
                <span className={cn("text-xs font-medium", charactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>
                  {form.bodyCopy.length}/{SMS_BODY_LIMIT}
                </span>
              </span>
              <Textarea value={form.bodyCopy} onChange={(event) => setForm((current) => ({ ...current, bodyCopy: event.target.value }))} className="min-h-24" />
              <span className={cn("mt-1.5 block text-xs", charactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>
                {charactersRemaining >= 0 ? `${charactersRemaining} characters remaining.` : `${Math.abs(charactersRemaining)} characters over the SMS limit.`}
              </span>
            </label>}
            {needsSms && <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">CTA / Link / Open Behavior</span>
              <Input value={form.ctaLink} onChange={(event) => setForm((current) => ({ ...current, ctaLink: event.target.value }))} />
            </label>}
            {needsPush && <>
            <p className="sm:col-span-2 border-t pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push message</p>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Title</span>
              <Input value={form.pushTitle} onChange={(event) => setForm((current) => ({ ...current, pushTitle: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Subtitle</span>
              <Input value={form.pushSubtitle} onChange={(event) => setForm((current) => ({ ...current, pushSubtitle: event.target.value }))} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 flex items-center justify-between gap-3"><span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Body Copy</span><span className={cn("text-xs font-medium", pushCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>{form.pushBodyCopy.length}/{SMS_BODY_LIMIT}</span></span>
              <Textarea value={form.pushBodyCopy} onChange={(event) => setForm((current) => ({ ...current, pushBodyCopy: event.target.value }))} className="min-h-24" />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Deep Link / Open Behavior</span>
              <Input value={form.pushCtaLink} onChange={(event) => setForm((current) => ({ ...current, pushCtaLink: event.target.value }))} />
            </label>
            </>}
            {form.messageVariants.length > 0 && (
              <div className="sm:col-span-2 rounded-md border bg-muted/20 p-3">
                <div className="mb-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Market-Specific Message Content</p>
                  <p className="text-xs text-muted-foreground">Optional overrides for selected markets. Leave a market body blank to use the shared body copy.</p>
                </div>
                <div className="flex flex-col gap-3">
                  {form.messageVariants.map((variant) => {
                    const variantCharactersRemaining = SMS_BODY_LIMIT - variant.bodyCopy.length;
                    return (
                      <div key={variant.market} className="rounded-md border bg-background p-3">
                        <p className="mb-3 text-sm font-medium">{MARKET_LABELS[variant.market] ?? variant.market}</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {needsSms && <>
                          <label className="block text-sm">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Title</span>
                            <Input value={variant.title} onChange={(event) => setVariantField(variant.market, "title", event.target.value)} />
                          </label>
                          <label className="block text-sm">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Subtitle</span>
                            <Input value={variant.subtitle} onChange={(event) => setVariantField(variant.market, "subtitle", event.target.value)} />
                          </label>
                          <label className="block text-sm sm:col-span-2">
                            <span className="mb-1 flex items-center justify-between gap-3">
                              <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Body Copy</span>
                              <span className={cn("text-xs font-medium", variantCharactersRemaining < 0 ? "text-destructive" : "text-muted-foreground")}>
                                {variant.bodyCopy.length}/{SMS_BODY_LIMIT}
                              </span>
                            </span>
                            <Textarea value={variant.bodyCopy} onChange={(event) => setVariantField(variant.market, "bodyCopy", event.target.value)} className="min-h-24" />
                          </label>
                          <label className="block text-sm sm:col-span-2">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">CTA / Link / Open Behavior</span>
                            <Input value={variant.ctaLink} onChange={(event) => setVariantField(variant.market, "ctaLink", event.target.value)} />
                          </label>
                          </>}
                          {needsPush && <>
                          <p className="sm:col-span-2 border-t pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push message</p>
                          <label className="block text-sm">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Title</span>
                            <Input value={variant.pushTitle} onChange={(event) => setVariantField(variant.market, "pushTitle", event.target.value)} />
                          </label>
                          <label className="block text-sm">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Subtitle</span>
                            <Input value={variant.pushSubtitle} onChange={(event) => setVariantField(variant.market, "pushSubtitle", event.target.value)} />
                          </label>
                          <label className="block text-sm sm:col-span-2">
                            <span className="mb-1 flex items-center justify-between gap-3"><span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Body Copy</span><span className="text-xs text-muted-foreground">{variant.pushBodyCopy.length}/{SMS_BODY_LIMIT}</span></span>
                            <Textarea value={variant.pushBodyCopy} onChange={(event) => setVariantField(variant.market, "pushBodyCopy", event.target.value)} className="min-h-24" />
                          </label>
                          <label className="block text-sm sm:col-span-2">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Deep Link / Open Behavior</span>
                            <Input value={variant.pushCtaLink} onChange={(event) => setVariantField(variant.market, "pushCtaLink", event.target.value)} />
                          </label>
                          </>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="sm:col-span-2">
              <ChangeReasonField value={form.changeReason} onChange={(value) => setForm((current) => ({ ...current, changeReason: value }))} />
            </div>
            <div className="sm:col-span-2">
              <Button type="button" className="bg-primaryCol text-white" disabled={saving} onClick={save}>
                Save version
              </Button>
            </div>
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
        <DetailField label="Campaign Name" value={sms.campaignName} />
        {sms.sendDate && <DetailField label="Send Date / Time" value={formatDateTime(sms.sendDate)} />}
        {sms.requestorName && <DetailField label="Requestor" value={sms.requestorName} />}
        {sms.sendList && <DetailField label="Send List" value={sms.sendList} />}
        <DetailField label="Delivery Method" value={sms.deliveryMethod === "PUSH" ? "Push only" : sms.deliveryMethod === "SMS_AND_PUSH" ? "SMS and push" : sms.deliveryMethod === "PUSH_SMS_FALLBACK" ? "Push with SMS fallback" : "SMS only"} />
        {needsSms && <DetailField label="SMS Character Count" value={`${sms.bodyCopy.length}/${SMS_BODY_LIMIT}`} />}
        {needsPush && <DetailField label="Push Character Count" value={`${sms.pushBodyCopy?.length ?? 0}/${SMS_BODY_LIMIT}`} />}
      </dl>

      {(sms.markets.length > 0 || sms.cultures.length > 0) && (
        <div className="border-t pt-3">
          <dt className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Markets &amp; Languages
          </dt>
          <MarketLanguageSummary
            markets={sms.markets.map((market) => market.market)}
            cultures={sms.cultures.map((culture) => culture.cultureCode)}
          />
        </div>
      )}

      <div className="space-y-3 border-t pt-3">
        {needsSms && sms.title && (
          <div>
            <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Title</dt>
            <dd className="text-sm">{sms.title}</dd>
          </div>
        )}
        {needsSms && sms.subtitle && (
          <div>
            <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Subtitle</dt>
            <dd className="text-sm">{sms.subtitle}</dd>
          </div>
        )}
        {needsSms && <div>
          <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Body Copy</dt>
          <dd className="whitespace-pre-wrap text-sm leading-relaxed">{sms.bodyCopy}</dd>
        </div>}
        {needsSms && sms.ctaLink && (
          <div>
            <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">CTA / Link / Open Behavior</dt>
            <dd className="break-all text-sm">{sms.ctaLink}</dd>
          </div>
        )}
        {needsPush && (
          <div className="border-t pt-3">
            <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Message</dt>
            {sms.pushTitle && <dd className="text-sm font-semibold">{sms.pushTitle}</dd>}
            {sms.pushSubtitle && <dd className="text-xs text-muted-foreground">{sms.pushSubtitle}</dd>}
            <dd className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{sms.pushBodyCopy}</dd>
            {sms.pushCtaLink && <dd className="mt-1 break-all text-sm">{sms.pushCtaLink}</dd>}
          </div>
        )}
        {sms.messageVariants.length > 0 && (
          <div>
            <dt className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Market-Specific Message Content</dt>
            <div className="grid gap-3 md:grid-cols-2">
              {sms.messageVariants.map((variant) => (
                <div key={variant.id} className="rounded-md border bg-background p-3">
                  <p className="text-sm font-medium">{MARKET_LABELS[variant.market] ?? variant.market}</p>
                  {variant.title && <p className="mt-2 text-sm font-semibold">{variant.title}</p>}
                  {variant.subtitle && <p className="text-xs text-muted-foreground">{variant.subtitle}</p>}
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{variant.bodyCopy}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{variant.bodyCopy.length}/{SMS_BODY_LIMIT} characters</p>
                  {variant.ctaLink && <p className="mt-2 break-all text-xs text-primaryCol">{variant.ctaLink}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {sms.sendListAttachments.length > 0 && (
        <div className="border-t pt-3">
          <dt className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Targeted Send List Documents</dt>
          <div className="flex flex-col gap-2">
            {sms.sendListAttachments.map((attachment) => (
              <a
                key={attachment.id}
                href={`/api/workRequest/${requestId}/smsNotification/sendListAttachments/${attachment.id}/download`}
                className="flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2 text-sm transition-colors hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{attachment.fileName}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatBytes(attachment.sizeBytes)} - uploaded {formatDate(attachment.uploadedAt)}
                  </span>
                </span>
                <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            ))}
          </div>
        </div>
      )}
    </WorkItemSingleRecordTable>
  );
}

const WHATSAPP_SEND_LIST_OPTIONS = ["All"];
const WHATSAPP_SEND_LIST_DATALIST_ID = "whatsapp-request-send-list-options";

function WhatsappRequestCard({
  whatsapp,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  confirmLateUpdate,
}: {
  whatsapp: WhatsappRequestData;
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editing, setEditing] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const sendListFileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    sendDate: whatsapp.sendDate ? whatsapp.sendDate.slice(0, 10) : "",
    requestorName: whatsapp.requestorName ?? "",
    messageTitle: whatsapp.messageTitle ?? "",
    messageName: whatsapp.messageName,
    country: whatsapp.country ?? "",
    language: whatsapp.language ?? "",
    departmentBilled: whatsapp.departmentBilled ?? "",
    sendList: whatsapp.sendList ?? "",
    attributes: whatsapp.attributes ?? "",
    bodyCopy: whatsapp.bodyCopy,
    autoReplyMessage: whatsapp.autoReplyMessage ?? "",
    imageHeadline: whatsapp.imageHeadline ?? "",
    imageInstructions: whatsapp.imageInstructions ?? "",
    imagePath: whatsapp.imagePath ?? "",
    cta: whatsapp.cta ?? "",
    linkTo: whatsapp.linkTo ?? "",
    acceptedKeywords: whatsapp.acceptedKeywords ?? "",
    internalNotes: whatsapp.internalNotes ?? "",
    markets: whatsapp.markets.map((market) => market.market).join(", "),
    cultures: whatsapp.cultures.map((culture) => culture.cultureCode).join(", "),
    changeReason: "",
  });

  function resetForm() {
    setForm({
      sendDate: whatsapp.sendDate ? whatsapp.sendDate.slice(0, 10) : "",
      requestorName: whatsapp.requestorName ?? "",
      messageTitle: whatsapp.messageTitle ?? "",
      messageName: whatsapp.messageName,
      country: whatsapp.country ?? "",
      language: whatsapp.language ?? "",
      departmentBilled: whatsapp.departmentBilled ?? "",
      sendList: whatsapp.sendList ?? "",
      attributes: whatsapp.attributes ?? "",
      bodyCopy: whatsapp.bodyCopy,
      autoReplyMessage: whatsapp.autoReplyMessage ?? "",
      imageHeadline: whatsapp.imageHeadline ?? "",
      imageInstructions: whatsapp.imageInstructions ?? "",
      imagePath: whatsapp.imagePath ?? "",
      cta: whatsapp.cta ?? "",
      linkTo: whatsapp.linkTo ?? "",
      acceptedKeywords: whatsapp.acceptedKeywords ?? "",
      internalNotes: whatsapp.internalNotes ?? "",
      markets: whatsapp.markets.map((market) => market.market).join(", "),
      cultures: whatsapp.cultures.map((culture) => culture.cultureCode).join(", "),
      changeReason: "",
    });
  }

  async function save() {
    if (!form.messageName.trim()) {
      toast.error("Name of message is required.");
      return;
    }
    if (!form.bodyCopy.trim()) {
      toast.error("Body copy is required.");
      return;
    }

    if (!(await confirmLateUpdate())) return;

    setSaving(true);
    try {
      const body = new FormData();
      body.append("sendDate", form.sendDate);
      body.append("requestorName", form.requestorName);
      body.append("messageTitle", form.messageTitle);
      body.append("messageName", form.messageName);
      body.append("country", "Mexico");
      body.append("language", "Spanish");
      body.append("departmentBilled", form.departmentBilled);
      body.append("sendList", form.sendList);
      body.append("attributes", form.attributes);
      body.append("bodyCopy", form.bodyCopy);
      body.append("autoReplyMessage", form.autoReplyMessage);
      body.append("imageHeadline", form.imageHeadline);
      body.append("imageInstructions", form.imageInstructions);
      body.append("imagePath", form.imagePath);
      body.append("cta", form.cta);
      body.append("linkTo", form.linkTo);
      body.append("acceptedKeywords", form.acceptedKeywords);
      body.append("internalNotes", form.internalNotes);
      body.append("markets", JSON.stringify(["MX"]));
      body.append("cultures", JSON.stringify(["es-MX"]));
      body.append("changeReason", form.changeReason);
      Array.from(sendListFileRef.current?.files ?? []).forEach((file) =>
        body.append("sendListFiles", file)
      );

      const response = await fetch(`/api/workRequest/${requestId}/whatsappRequest`, {
        method: "PUT",
        body,
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          typeof result?.error === "string"
            ? result.error
            : "Unable to update MX WhatsApp request"
        );
      }

      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditing(false);
      if (sendListFileRef.current) sendListFileRef.current.value = "";
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update MX WhatsApp request.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkItemSingleRecordTable
      title={whatsapp.messageName}
      subtitle={whatsapp.messageTitle || "MX WhatsApp Request Form"}
      detailLabel="Send list"
      detailValue={whatsapp.sendList || "Not specified"}
      secondaryLabel={whatsapp.sendDate ? "Send date" : undefined}
      secondaryValue={whatsapp.sendDate ? formatDate(whatsapp.sendDate) : undefined}
      actions={
        <>
          <WorkItemExportButtons requestId={requestId} entityType="whatsapp-request" entityId={whatsapp.id} />
          <VersionButton open={versionsOpen} onToggle={() => setVersionsOpen((current) => !current)} />
          <EditActions
            editing={editing}
            saving={saving}
            onEdit={() => {
              resetForm();
              setEditing(true);
            }}
            onCancel={() => setEditing(false)}
          />
        </>
      }
    >

      {versionsOpen && (
        <WorkItemVersionPanel
          requestId={requestId}
          entityType="whatsapp-request"
          entityId={whatsapp.id}
          onReverted={onUpdated}
          adoUpdatesEnabled={adoUpdatesEnabled}
        />
      )}

      {editing && (
        <div className="rounded-md border bg-background p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Name of Message</span>
              <Input value={form.messageName} onChange={(event) => setForm((current) => ({ ...current, messageName: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Send Date</span>
              <Input type="date" value={form.sendDate} onChange={(event) => setForm((current) => ({ ...current, sendDate: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Requestor&apos;s Name</span>
              <Input value={form.requestorName} onChange={(event) => setForm((current) => ({ ...current, requestorName: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Message Title (Internal)</span>
              <Input value={form.messageTitle} onChange={(event) => setForm((current) => ({ ...current, messageTitle: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Department Billed</span>
              <Input value={form.departmentBilled} onChange={(event) => setForm((current) => ({ ...current, departmentBilled: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Send List</span>
              <Input list={WHATSAPP_SEND_LIST_DATALIST_ID} value={form.sendList} onChange={(event) => setForm((current) => ({ ...current, sendList: event.target.value }))} />
              <datalist id={WHATSAPP_SEND_LIST_DATALIST_ID}>
                {WHATSAPP_SEND_LIST_OPTIONS.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>
            <div className="sm:col-span-2">
              <MarketLanguageSelector
                markets={commaListToArray(form.markets)}
                cultures={commaListToArray(form.cultures)}
                onChange={({ markets, cultures }) =>
                  setForm((current) => ({
                    ...current,
                    markets: markets.join(", "),
                    cultures: cultures.join(", "),
                    country: communicationMarketLabels(markets) || current.country,
                    language: communicationLanguageLabels(cultures) || current.language,
                  }))
                }
              />
            </div>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Attributes</span>
              <Input value={form.attributes} onChange={(event) => setForm((current) => ({ ...current, attributes: event.target.value }))} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Targeted Send List Upload</span>
              <input
                ref={sendListFileRef}
                type="file"
                multiple
                accept=".csv,.xlsx,.xls,.doc,.docx,.pdf,.txt"
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
              />
              <span className="mt-1.5 block text-xs text-muted-foreground">
                Optional. Existing uploaded send-list documents stay attached; new files are added to this version.
              </span>
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Body Copy</span>
              <Textarea value={form.bodyCopy} onChange={(event) => setForm((current) => ({ ...current, bodyCopy: event.target.value }))} className="min-h-24" />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Auto-Reply Message</span>
              <Textarea value={form.autoReplyMessage} onChange={(event) => setForm((current) => ({ ...current, autoReplyMessage: event.target.value }))} className="min-h-20" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Image Headline</span>
              <Input value={form.imageHeadline} onChange={(event) => setForm((current) => ({ ...current, imageHeadline: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Image Path</span>
              <Input value={form.imagePath} onChange={(event) => setForm((current) => ({ ...current, imagePath: event.target.value }))} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Image Instructions</span>
              <Textarea value={form.imageInstructions} onChange={(event) => setForm((current) => ({ ...current, imageInstructions: event.target.value }))} className="min-h-20" />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">CTA</span>
              <Input value={form.cta} onChange={(event) => setForm((current) => ({ ...current, cta: event.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Link To</span>
              <Input value={form.linkTo} onChange={(event) => setForm((current) => ({ ...current, linkTo: event.target.value }))} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Accepted Keywords</span>
              <Input value={form.acceptedKeywords} onChange={(event) => setForm((current) => ({ ...current, acceptedKeywords: event.target.value }))} />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Internal Notes</span>
              <Textarea value={form.internalNotes} onChange={(event) => setForm((current) => ({ ...current, internalNotes: event.target.value }))} className="min-h-20" />
            </label>
            <div className="sm:col-span-2">
              <ChangeReasonField value={form.changeReason} onChange={(value) => setForm((current) => ({ ...current, changeReason: value }))} />
            </div>
            <div className="sm:col-span-2">
              <Button type="button" className="bg-primaryCol text-white" disabled={saving} onClick={save}>
                Save version
              </Button>
            </div>
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
        <DetailField label="Name of Message" value={whatsapp.messageName} />
        {whatsapp.sendDate && <DetailField label="Send Date" value={formatDate(whatsapp.sendDate)} />}
        {whatsapp.requestorName && <DetailField label="Requestor" value={whatsapp.requestorName} />}
        {whatsapp.messageTitle && <DetailField label="Message Title" value={whatsapp.messageTitle} />}
        {whatsapp.departmentBilled && <DetailField label="Department Billed" value={whatsapp.departmentBilled} />}
        {whatsapp.sendList && <DetailField label="Send List" value={whatsapp.sendList} />}
        {whatsapp.attributes && <DetailField label="Attributes" value={whatsapp.attributes} />}
      </dl>

      {(whatsapp.markets.length > 0 || whatsapp.cultures.length > 0) && (
        <div className="border-t pt-3">
          <dt className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Markets &amp; Languages
          </dt>
          <MarketLanguageSummary
            markets={whatsapp.markets.map((market) => market.market)}
            cultures={whatsapp.cultures.map((culture) => culture.cultureCode)}
          />
        </div>
      )}

      <div className="space-y-3 border-t pt-3">
        <div>
          <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Body Copy</dt>
          <dd className="whitespace-pre-wrap text-sm leading-relaxed">{whatsapp.bodyCopy}</dd>
        </div>
        {whatsapp.autoReplyMessage && (
          <div>
            <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Auto-Reply Message</dt>
            <dd className="whitespace-pre-wrap text-sm leading-relaxed">{whatsapp.autoReplyMessage}</dd>
          </div>
        )}
        {(whatsapp.imageHeadline || whatsapp.imageInstructions || whatsapp.imagePath) && (
          <div className="grid gap-3 rounded-md border bg-background p-3 sm:grid-cols-2">
            {whatsapp.imageHeadline && <DetailField label="Image Headline" value={whatsapp.imageHeadline} />}
            {whatsapp.imagePath && <DetailField label="Image Path" value={whatsapp.imagePath} />}
            {whatsapp.imageInstructions && (
              <div className="sm:col-span-2">
                <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Image Instructions</dt>
                <dd className="whitespace-pre-wrap text-sm leading-relaxed">{whatsapp.imageInstructions}</dd>
              </div>
            )}
          </div>
        )}
        {(whatsapp.cta || whatsapp.linkTo || whatsapp.acceptedKeywords) && (
          <div className="grid gap-3 rounded-md border bg-background p-3 sm:grid-cols-3">
            {whatsapp.cta && <DetailField label="CTA" value={whatsapp.cta} />}
            {whatsapp.linkTo && <DetailField label="Link To" value={whatsapp.linkTo} />}
            {whatsapp.acceptedKeywords && <DetailField label="Accepted Keywords" value={whatsapp.acceptedKeywords} />}
          </div>
        )}
        {whatsapp.internalNotes && (
          <div>
            <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Internal Notes</dt>
            <dd className="whitespace-pre-wrap text-sm leading-relaxed">{whatsapp.internalNotes}</dd>
          </div>
        )}
      </div>

      {whatsapp.sendListAttachments.length > 0 && (
        <div className="border-t pt-3">
          <dt className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Targeted Send List Documents</dt>
          <div className="flex flex-col gap-2">
            {whatsapp.sendListAttachments.map((attachment) => (
              <a
                key={attachment.id}
                href={`/api/workRequest/${requestId}/whatsappRequest/sendListAttachments/${attachment.id}/download`}
                className="flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2 text-sm transition-colors hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{attachment.fileName}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatBytes(attachment.sizeBytes)} - uploaded {formatDate(attachment.uploadedAt)}
                  </span>
                </span>
                <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            ))}
          </div>
        </div>
      )}
    </WorkItemSingleRecordTable>
  );
}

function GeneralWebRequestsList({
  items,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  confirmLateUpdate,
}: {
  items: GeneralWebRequestData[];
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [versionPanelId, setVersionPanelId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());
  const [savingId, setSavingId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: "",
    detailsHtml: "",
    imagePaths: "",
    changeReason: "",
  });

  function startEdit(item: GeneralWebRequestData) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      detailsHtml: item.detailsHtml ?? "",
      imagePaths: item.imagePaths ?? "",
      changeReason: "",
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  async function save(item: GeneralWebRequestData) {
    if (!(await confirmLateUpdate())) return;

    setSavingId(item.id);
    try {
      const body = new FormData();
      body.append("title", form.title);
      body.append("detailsHtml", form.detailsHtml);
      body.append("imagePaths", form.imagePaths);
      body.append("changeReason", form.changeReason);
      Array.from(fileRef.current?.files ?? []).forEach((file) => body.append("files", file));

      const response = await fetch(`/api/workRequest/${requestId}/generalWeb/${item.id}`, {
        method: "PUT",
        body,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to update request");
      }

      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditingId(null);
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update general web request.");
    } finally {
      setSavingId(null);
    }
  }

  function toggleExpanded(itemId: number) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  return (
    <WorkItemTableShell minWidth="min-w-[920px]">
      <WorkItemTableHead>
        <WorkItemTableHeaderCell className="w-10">
          <span className="sr-only">Expand</span>
        </WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Request</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Attachments</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Updated</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell align="right">Actions</WorkItemTableHeaderCell>
      </WorkItemTableHead>
      <tbody>
        {items.map((item) => {
          const imagePathList = splitImagePaths(item.imagePaths);
          const expanded = expandedIds.has(item.id);
          return (
            <Fragment key={item.id}>
              <tr className={cn("border-b transition-colors", expanded && "bg-muted/20")}>
                <td className="px-3 py-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-expanded={expanded}
                    aria-label={`${expanded ? "Collapse" : "Expand"} ${item.title}`}
                    onClick={() => toggleExpanded(item.id)}
                  >
                    <ChevronRight className={cn("h-4 w-4 transition-transform", expanded && "rotate-90")} />
                  </Button>
                </td>
                <td className="px-3 py-3">
                  <div className="font-semibold">{item.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {imagePathList.length} image path{imagePathList.length === 1 ? "" : "s"}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <span className="inline-flex items-center rounded-full border bg-background px-2.5 py-1 text-xs font-medium">
                    {item.attachments.length}
                  </span>
                </td>
                <td className="px-3 py-3 text-xs text-muted-foreground">{formatDate(item.updatedAt)}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    <WorkItemExportButtons requestId={requestId} entityType="general-web-request" entityId={item.id} />
                    <VersionButton
                      open={versionPanelId === item.id}
                      onToggle={() => setVersionPanelId((current) => (current === item.id ? null : item.id))}
                    />
                    <EditActions
                      editing={editingId === item.id}
                      saving={savingId === item.id}
                      onEdit={() => startEdit(item)}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                </td>
              </tr>

              {versionPanelId === item.id && (
                <tr className="border-b bg-background">
                  <td colSpan={5} className="px-4 py-4">
                    <WorkItemVersionPanel
                      requestId={requestId}
                      entityType="general-web-request"
                      entityId={item.id}
                      onReverted={onUpdated}
                      adoUpdatesEnabled={adoUpdatesEnabled}
                    />
                  </td>
                </tr>
              )}

              {editingId === item.id && (
                <tr className="border-b bg-muted/10">
                  <td colSpan={5} className="px-4 py-4">
                <div className="grid gap-3">
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Title
                    </span>
                    <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
                  </label>
                  <div>
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Details
                    </span>
                    <RichTextEditor value={form.detailsHtml} onChange={(value) => setForm((current) => ({ ...current, detailsHtml: value }))} />
                  </div>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Image Paths
                    </span>
                    <Textarea
                      value={form.imagePaths}
                      onChange={(event) => setForm((current) => ({ ...current, imagePaths: event.target.value }))}
                      className="min-h-24 font-mono text-xs"
                      placeholder="One image path or URL per line"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Add Attachments
                    </span>
                    <input
                      ref={fileRef}
                      type="file"
                      multiple
                      className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
                    />
                    <span className="mt-1.5 block text-xs text-muted-foreground">
                      Existing attachments stay available. New files are added to this version.
                    </span>
                  </label>
                  <ChangeReasonField value={form.changeReason} onChange={(value) => setForm((current) => ({ ...current, changeReason: value }))} />
                  <div>
                    <Button type="button" className="bg-primaryCol text-white" disabled={savingId === item.id} onClick={() => save(item)}>
                      Save version
                    </Button>
                  </div>
                </div>
                  </td>
                </tr>
              )}

              {expanded && (
                <tr className="border-b bg-muted/10">
                  <td colSpan={5} className="px-4 py-4">
                    <div className="space-y-4">
                      {item.detailsHtml && (
                        <div className="rounded-md border bg-background px-3 py-3">
                          <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Details
                          </dt>
                          <RichTextDisplay html={item.detailsHtml} />
                        </div>
                      )}

                      {imagePathList.length > 0 && (
                        <div className="rounded-md border bg-background px-3 py-3">
                          <dt className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Image Paths
                          </dt>
                          <div className="flex flex-col gap-1.5">
                            {imagePathList.map((path) => (
                              <code key={path} className="break-all rounded bg-muted px-2 py-1 text-xs">
                                {path}
                              </code>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.attachments.length > 0 && (
                        <div className="rounded-md border bg-background">
                          <div className="flex items-center gap-2 border-b px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            <Paperclip className="h-3.5 w-3.5" />
                            Attachments
                          </div>
                          <div className="divide-y">
                            {item.attachments.map((attachment) => (
                              <div key={attachment.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                                <div className="min-w-0">
                                  <div className="break-all font-medium">{attachment.fileName}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {formatBytes(attachment.sizeBytes)} - uploaded {formatDate(attachment.uploadedAt)}
                                  </div>
                                </div>
                                <a
                                  href={`/api/workRequest/${requestId}/generalWeb/${item.id}/attachments/${attachment.id}/download`}
                                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Download
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </WorkItemTableShell>
  );
}

function PdpRequestsList({
  items,
  requestId,
  onUpdated,
  adoUpdatesEnabled,
  confirmLateUpdate,
}: {
  items: PdpRequestData[];
  requestId: string;
  onUpdated: () => void;
  adoUpdatesEnabled: boolean;
  confirmLateUpdate: ConfirmLateUpdate;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [versionPanelId, setVersionPanelId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());
  const [savingId, setSavingId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: "",
    sku: "",
    productName: "",
    requestType: "",
    markets: "",
    cultures: "",
    existingPdpUrl: "",
    referenceUrl: "",
    designLink: "",
    useSameAsUs: false,
    pageSectionsHtml: "",
    notes: "",
    changeReason: "",
  });

  function startEdit(item: PdpRequestData) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      sku: item.sku ?? "",
      productName: item.productName ?? "",
      requestType: item.requestType ?? "",
      markets: parseStoredList(item.markets).join(", "),
      cultures: parseStoredList(item.cultures).join(", "),
      existingPdpUrl: item.existingPdpUrl ?? "",
      referenceUrl: item.referenceUrl ?? "",
      designLink: item.designLink ?? "",
      useSameAsUs: item.useSameAsUs,
      pageSectionsHtml: item.pageSectionsHtml ?? "",
      notes: item.notes ?? "",
      changeReason: "",
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  async function save(item: PdpRequestData) {
    if (!(await confirmLateUpdate())) return;

    setSavingId(item.id);
    try {
      const body = new FormData();
      body.append("title", form.title);
      body.append("sku", form.sku);
      body.append("productName", form.productName);
      body.append("requestType", form.requestType);
      body.append("markets", JSON.stringify(splitImagePaths(form.markets)));
      body.append("cultures", JSON.stringify(splitImagePaths(form.cultures)));
      body.append("existingPdpUrl", form.existingPdpUrl);
      body.append("referenceUrl", form.referenceUrl);
      body.append("designLink", form.designLink);
      body.append("useSameAsUs", String(form.useSameAsUs));
      body.append("pageSectionsHtml", form.pageSectionsHtml);
      body.append("notes", form.notes);
      body.append("changeReason", form.changeReason);
      Array.from(fileRef.current?.files ?? []).forEach((file) => body.append("files", file));

      const response = await fetch(`/api/workRequest/${requestId}/pdpRequest/${item.id}`, {
        method: "PUT",
        body,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to update detail page request");
      }

      toast.success(getVersionSavedToast(adoUpdatesEnabled));
      setEditingId(null);
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update detail page request.");
    } finally {
      setSavingId(null);
    }
  }

  function toggleExpanded(itemId: number) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  return (
    <WorkItemTableShell minWidth="min-w-[980px]">
      <WorkItemTableHead>
        <WorkItemTableHeaderCell className="w-10">
          <span className="sr-only">Expand</span>
        </WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>SKU / Product</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Scope</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell>Attachments</WorkItemTableHeaderCell>
        <WorkItemTableHeaderCell align="right">Actions</WorkItemTableHeaderCell>
      </WorkItemTableHead>
      <tbody>
        {items.map((item) => {
          const expanded = expandedIds.has(item.id);
          const markets = parseStoredList(item.markets);
          const cultures = parseStoredList(item.cultures);
          return (
            <Fragment key={item.id}>
              <tr className={cn("border-b transition-colors", expanded && "bg-muted/20")}>
                <td className="px-3 py-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-expanded={expanded}
                    aria-label={`${expanded ? "Collapse" : "Expand"} ${item.title}`}
                    onClick={() => toggleExpanded(item.id)}
                  >
                    <ChevronRight className={cn("h-4 w-4 transition-transform", expanded && "rotate-90")} />
                  </Button>
                </td>
                <td className="px-3 py-3">
                  <div className="font-semibold">{item.productName || item.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {item.sku ? `SKU ${item.sku}` : item.title}
                  </div>
                </td>
                <td className="px-3 py-3 text-sm">
                  <div>{item.requestType || "Detail Page Request"}</div>
                  <div className="text-xs text-muted-foreground">
                    {[...markets, ...cultures].slice(0, 4).join(", ") || "No markets selected"}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <span className="inline-flex items-center rounded-full border bg-background px-2.5 py-1 text-xs font-medium">
                    {item.attachments.length}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    <WorkItemExportButtons requestId={requestId} entityType="pdp-request" entityId={item.id} />
                    <VersionButton
                      open={versionPanelId === item.id}
                      onToggle={() => setVersionPanelId((current) => (current === item.id ? null : item.id))}
                    />
                    <EditActions
                      editing={editingId === item.id}
                      saving={savingId === item.id}
                      onEdit={() => startEdit(item)}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                </td>
              </tr>

              {versionPanelId === item.id && (
                <tr className="border-b bg-background">
                  <td colSpan={5} className="px-4 py-4">
                    <WorkItemVersionPanel
                      requestId={requestId}
                      entityType="pdp-request"
                      entityId={item.id}
                      onReverted={onUpdated}
                      adoUpdatesEnabled={adoUpdatesEnabled}
                    />
                  </td>
                </tr>
              )}

              {editingId === item.id && (
                <tr className="border-b bg-muted/10">
                  <td colSpan={5} className="px-4 py-4">
                    <div className="grid gap-4">
                      <div className="grid gap-3 md:grid-cols-2">
                        <label className="block text-sm md:col-span-2">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Title
                          </span>
                          <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            SKU
                          </span>
                          <Input value={form.sku} onChange={(event) => setForm((current) => ({ ...current, sku: event.target.value }))} />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Product Name
                          </span>
                          <Input value={form.productName} onChange={(event) => setForm((current) => ({ ...current, productName: event.target.value }))} />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Request Type
                          </span>
                          <Input value={form.requestType} onChange={(event) => setForm((current) => ({ ...current, requestType: event.target.value }))} />
                        </label>
                        <label className="flex items-center gap-2 self-end text-sm">
                          <input
                            type="checkbox"
                            checked={form.useSameAsUs}
                            onChange={(event) => setForm((current) => ({ ...current, useSameAsUs: event.target.checked }))}
                          />
                          Same general layout as the US detail page
                        </label>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Markets
                          </span>
                          <Input value={form.markets} onChange={(event) => setForm((current) => ({ ...current, markets: event.target.value }))} placeholder="United States, Canada" />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Cultures
                          </span>
                          <Input value={form.cultures} onChange={(event) => setForm((current) => ({ ...current, cultures: event.target.value }))} placeholder="enUS, enCA" />
                        </label>
                      </div>
                      <div className="grid gap-3 md:grid-cols-3">
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Existing Detail Page URL
                          </span>
                          <Input value={form.existingPdpUrl} onChange={(event) => setForm((current) => ({ ...current, existingPdpUrl: event.target.value }))} />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Reference URL
                          </span>
                          <Input value={form.referenceUrl} onChange={(event) => setForm((current) => ({ ...current, referenceUrl: event.target.value }))} />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Supporting Link
                          </span>
                          <Input value={form.designLink} onChange={(event) => setForm((current) => ({ ...current, designLink: event.target.value }))} />
                        </label>
                      </div>
                      <div>
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Detail Page Brief
                        </span>
                        <RichTextEditor value={form.pageSectionsHtml} onChange={(value) => setForm((current) => ({ ...current, pageSectionsHtml: value }))} />
                      </div>
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Notes
                        </span>
                        <Textarea value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} className="min-h-20" />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Add Attachments
                        </span>
                        <input
                          ref={fileRef}
                          type="file"
                          multiple
                          className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-muted/80 transition-colors"
                        />
                        <span className="mt-1.5 block text-xs text-muted-foreground">
                          Existing attachments stay available. New files are added to this version.
                        </span>
                      </label>
                      <ChangeReasonField value={form.changeReason} onChange={(value) => setForm((current) => ({ ...current, changeReason: value }))} />
                      <div>
                        <Button type="button" className="bg-primaryCol text-white" disabled={savingId === item.id} onClick={() => save(item)}>
                          Save version
                        </Button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}

              {expanded && (
                <tr className="border-b bg-muted/10">
                  <td colSpan={5} className="px-4 py-4">
                    <div className="space-y-4">
                      <dl className="grid gap-3 rounded-md border bg-background p-3 text-sm md:grid-cols-3">
                        <DetailTerm label="Request Type" value={item.requestType} />
                        <DetailTerm label="Markets" value={markets.join(", ")} />
                        <DetailTerm label="Cultures" value={cultures.join(", ")} />
                        <DetailTerm label="Same as US" value={item.useSameAsUs ? "Yes" : "No"} />
                        <DetailTerm label="Existing Detail Page" value={item.existingPdpUrl} />
                        <DetailTerm label="Reference" value={item.referenceUrl} />
                        <DetailTerm label="Supporting Link" value={item.designLink} />
                      </dl>

                      {item.pageSectionsHtml && (
                        <div className="rounded-md border bg-background px-3 py-3">
                          <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Detail Page Brief
                          </dt>
                          <RichTextDisplay html={item.pageSectionsHtml} />
                        </div>
                      )}

                      {item.notes && (
                        <div className="rounded-md border bg-background px-3 py-3">
                          <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Notes
                          </dt>
                          <p className="whitespace-pre-wrap text-sm">{item.notes}</p>
                        </div>
                      )}

                      {item.attachments.length > 0 && (
                        <div className="rounded-md border bg-background">
                          <div className="flex items-center gap-2 border-b px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            <Paperclip className="h-3.5 w-3.5" />
                            Attachments
                          </div>
                          <div className="divide-y">
                            {item.attachments.map((attachment) => (
                              <div key={attachment.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                                <div className="min-w-0">
                                  <div className="break-all font-medium">{attachment.fileName}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {formatBytes(attachment.sizeBytes)} - uploaded {formatDate(attachment.uploadedAt)}
                                  </div>
                                </div>
                                <a
                                  href={`/api/workRequest/${requestId}/pdpRequest/${item.id}/attachments/${attachment.id}/download`}
                                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Download
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </WorkItemTableShell>
  );
}

function DetailTerm({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words">{value}</dd>
    </div>
  );
}

function parseStoredList(value: string | null | undefined) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
  } catch {
    // Support comma/newline values from edits or older records.
  }
  return splitImagePaths(value);
}

function splitImagePaths(value: string | null | undefined) {
  return (value ?? "")
    .split(/\r?\n|,/)
    .map((path) => path.trim())
    .filter(Boolean);
}

function WorkItemPicker({
  requestId,
  onNavigate,
  visibleTypeIds,
}: {
  requestId: string;
  onNavigate: (href: string) => void;
  visibleTypeIds: WorkItemTypeId[];
}) {
  const visibleTypeIdSet = new Set(visibleTypeIds);
  const requestTypeById = new Map(REQUEST_TYPES.map((type) => [type.id, type]));
  const availableCategories = WORK_ITEM_REQUEST_CATEGORIES.map((category) => ({
    ...category,
    types: category.itemIds
      .map((id) => requestTypeById.get(id))
      .filter(
        (type): type is RequestType =>
          type !== undefined && type.available && visibleTypeIdSet.has(type.id)
      ),
  })).filter((category) => category.types.length > 0);

  return (
    <div>
      <div className="flex gap-3 bg-muted/40 border rounded-lg px-4 py-4 mb-6">
        <Info className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
        <div className="text-sm leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground text-base">No work items yet</span>
          <br />
          A work item tells the web marketing team exactly what you need — whether that&apos;s adding
          a product to the website, running a promotion, or creating an email. One request can have
          multiple work items.
        </div>
      </div>

      <div className="rounded-lg border border-dashed bg-background px-4 py-5 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="font-semibold">Add a work item</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick a category and item type to continue.
          </p>
        </div>
        {availableCategories.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="mt-4 w-full bg-primaryCol text-white sm:mt-0 sm:w-auto">
                <Plus className="h-4 w-4" />
                Choose work item
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>Choose item type</DropdownMenuLabel>
              {availableCategories.map((category, categoryIndex) => (
                <Fragment key={category.label}>
                  {categoryIndex > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {category.label}
                  </DropdownMenuLabel>
                  <DropdownMenuGroup>
                    {category.types.map((type) => (
                      <DropdownMenuItem
                        key={type.id}
                        onSelect={(event) => {
                          event.preventDefault();
                          onNavigate(type.href(requestId));
                        }}
                      >
                        <type.icon className="h-4 w-4" />
                        {type.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="mt-4 rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground sm:mt-0">
            No work item types are available for your selected department.
          </div>
        )}
      </div>
    </div>
  );
}

// ── Add item dropdown (populated state) ───────────────────────────

function AddItemDropdown({
  requestId,
  onNavigate,
  visibleTypeIds,
}: {
  requestId: string;
  onNavigate: (href: string) => void;
  visibleTypeIds: WorkItemTypeId[];
}) {
  const visibleTypeIdSet = new Set(visibleTypeIds);
  const requestTypeById = new Map(REQUEST_TYPES.map((type) => [type.id, type]));
  const availableCategories = WORK_ITEM_REQUEST_CATEGORIES.map((category) => ({
    ...category,
    types: category.itemIds
      .map((id) => requestTypeById.get(id))
      .filter(
        (type): type is RequestType =>
          type !== undefined && type.available && visibleTypeIdSet.has(type.id)
      ),
  })).filter((category) => category.types.length > 0);
  const comingSoonCategories = WORK_ITEM_REQUEST_CATEGORIES.map((category) => ({
    ...category,
    types: category.itemIds
      .map((id) => requestTypeById.get(id))
      .filter(
        (type): type is RequestType =>
          type !== undefined && !type.available && visibleTypeIdSet.has(type.id)
      ),
  })).filter((category) => category.types.length > 0);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="bg-primaryCol text-white">
          <Plus className="h-3.5 w-3.5" />
          Add item
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Choose item type</DropdownMenuLabel>
        {availableCategories.length > 0 ? (
          availableCategories.map((category, categoryIndex) => (
            <Fragment key={category.label}>
              {categoryIndex > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {category.label}
              </DropdownMenuLabel>
              <DropdownMenuGroup>
                {category.types.map((type) => (
                  <DropdownMenuItem key={type.id} asChild>
                    <button
                      className="flex w-full cursor-pointer items-center gap-2"
                      onClick={() => onNavigate(type.href(requestId))}
                    >
                      <type.icon className="h-4 w-4 shrink-0" />
                      <span>{type.label}</span>
                    </button>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </Fragment>
          ))
        ) : (
          <DropdownMenuItem disabled>No available item types</DropdownMenuItem>
        )}
        {comingSoonCategories.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Coming soon</DropdownMenuLabel>
            {comingSoonCategories.map((category, categoryIndex) => (
              <Fragment key={category.label}>
                {categoryIndex > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  {category.label}
                </DropdownMenuLabel>
                <DropdownMenuGroup>
                  {category.types.map((type) => (
                    <DropdownMenuItem key={type.id} disabled className="flex items-center gap-2">
                      <type.icon className="h-4 w-4 shrink-0" />
                      <span className="flex-1">{type.label}</span>
                      <span className="rounded bg-muted px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                        Soon
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </Fragment>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Shared field component ────────────────────────────────────────

function DetailField({
  label,
  value,
}: {
  label: string;
  value: ReactNode | null | undefined;
}) {
  return (
    <div>
      <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">{label}</dt>
      <dd className="text-sm font-medium break-words">
        {value ?? <span className="text-muted-foreground font-normal">—</span>}
      </dd>
    </div>
  );
}

function RichTextDisplay({ html }: { html: string }) {
  const sanitizedHtml = sanitizeRichTextHtml(html);

  return (
    <dd
      className={cn(
        "text-sm leading-relaxed text-foreground",
        "[&_a]:font-medium [&_a]:text-primaryCol [&_a]:underline",
        "[&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
        "[&_img]:mt-3 [&_img]:h-auto [&_img]:max-h-80 [&_img]:max-w-full [&_img]:rounded-md [&_img]:border",
        "[&_li]:ml-4 [&_ol]:list-decimal [&_p]:mb-2 [&_ul]:list-disc"
      )}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
}
