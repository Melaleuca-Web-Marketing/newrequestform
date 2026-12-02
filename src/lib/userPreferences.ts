export const USER_PROFILE_STORAGE_KEY = "melaleuca-request-form:user-profile:v1";
export const USER_PROFILE_UPDATED_EVENT = "melaleuca-request-form:user-profile-updated";
export const USER_PROFILE_EMAIL_COOKIE = "melaleuca_request_profile_email";

export const WORK_ITEM_TYPE_IDS = [
  "open-stock-sku",
  "coupon-promo",
  "upload-promo",
  "pdp-request",
  "email",
  "sms",
  "whatsapp",
  "general-web",
  "grow",
] as const;

export type WorkItemTypeId = (typeof WORK_ITEM_TYPE_IDS)[number];

export const DEPARTMENTS = [
  { id: "web-marketing", label: "Web Marketing" },
  { id: "marketing", label: "Marketing" },
  { id: "product-marketing", label: "Product Marketing" },
  { id: "promotions", label: "Promotions" },
  { id: "email-marketing", label: "Email Marketing" },
  { id: "creative", label: "Creative" },
  { id: "operations", label: "Operations" },
  { id: "sales", label: "Sales" },
  { id: "admin", label: "Administrative" },
] as const;

export type DepartmentId = (typeof DEPARTMENTS)[number]["id"];

export type UserProfilePreferences = {
  name: string;
  email: string;
  department: DepartmentId | "";
};

export const DEFAULT_USER_PROFILE: UserProfilePreferences = {
  name: "",
  email: "",
  department: "",
};

const DEPARTMENT_IDS = new Set<string>(DEPARTMENTS.map((department) => department.id));
const DEPARTMENT_LABEL_TO_ID = new Map<string, DepartmentId>(
  DEPARTMENTS.map((department) => [department.label.toLowerCase(), department.id])
);

function normalizeDepartmentId(value: unknown): DepartmentId | "" {
  if (typeof value !== "string") return "";

  const trimmedValue = value.trim();
  if (DEPARTMENT_IDS.has(trimmedValue)) {
    return trimmedValue as DepartmentId;
  }

  return DEPARTMENT_LABEL_TO_ID.get(trimmedValue.toLowerCase()) ?? "";
}

const PRODUCT_STORE_WORK_ITEMS: WorkItemTypeId[] = [
  "open-stock-sku",
  "pdp-request",
  "coupon-promo",
  "upload-promo",
];

const COMMUNICATIONS_WORK_ITEMS: WorkItemTypeId[] = [
  "email",
  "sms",
  "whatsapp",
];

const GENERAL_WORK_ITEMS: WorkItemTypeId[] = ["general-web"];

const MARKETING_WORK_ITEMS: WorkItemTypeId[] = [
  ...PRODUCT_STORE_WORK_ITEMS,
  ...COMMUNICATIONS_WORK_ITEMS,
  ...GENERAL_WORK_ITEMS,
];

const WORK_ITEM_DEPARTMENT_ACCESS: Record<DepartmentId, WorkItemTypeId[]> = {
  "web-marketing": MARKETING_WORK_ITEMS,
  marketing: MARKETING_WORK_ITEMS,
  "product-marketing": MARKETING_WORK_ITEMS,
  promotions: MARKETING_WORK_ITEMS,
  "email-marketing": MARKETING_WORK_ITEMS,
  creative: MARKETING_WORK_ITEMS,
  operations: GENERAL_WORK_ITEMS,
  sales: [...COMMUNICATIONS_WORK_ITEMS, "grow", ...GENERAL_WORK_ITEMS],
  admin: WORK_ITEM_TYPE_IDS.slice(),
};

export function sanitizeUserProfile(value: unknown): UserProfilePreferences {
  if (!value || typeof value !== "object") return DEFAULT_USER_PROFILE;

  const candidate = value as Partial<UserProfilePreferences>;
  const department = normalizeDepartmentId(candidate.department);

  return {
    name: typeof candidate.name === "string" ? candidate.name : "",
    email: typeof candidate.email === "string" ? candidate.email : "",
    department,
  };
}

export function getDepartmentLabel(departmentId: DepartmentId | "") {
  return DEPARTMENTS.find((department) => department.id === departmentId)?.label ?? "";
}

export function getVisibleWorkItemTypeIds(departmentId: DepartmentId | ""): WorkItemTypeId[] {
  if (!departmentId) {
    return GENERAL_WORK_ITEMS;
  }

  return WORK_ITEM_DEPARTMENT_ACCESS[departmentId];
}
