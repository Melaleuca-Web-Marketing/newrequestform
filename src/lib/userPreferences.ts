export const USER_PROFILE_STORAGE_KEY = "melaleuca-request-form:user-profile:v1";
export const USER_PROFILE_UPDATED_EVENT = "melaleuca-request-form:user-profile-updated";
export const USER_PROFILE_EMAIL_COOKIE = "melaleuca_request_profile_email";

export const WORK_ITEM_TYPE_IDS = [
  "open-stock-sku",
  "coupon-promo",
  "upload-promo",
  "email",
  "sms",
  "whatsapp",
  "general-web",
  "grow",
] as const;

export type WorkItemTypeId = (typeof WORK_ITEM_TYPE_IDS)[number];

export const DEPARTMENTS = [
  { id: "web-marketing", label: "Web Marketing" },
  { id: "product-marketing", label: "Product Marketing" },
  { id: "promotions", label: "Promotions" },
  { id: "email-marketing", label: "Email Marketing" },
  { id: "creative", label: "Creative" },
  { id: "operations", label: "Operations" },
  { id: "admin", label: "Admin" },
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

const WORK_ITEM_DEPARTMENT_ACCESS: Record<DepartmentId, WorkItemTypeId[]> = {
  "web-marketing": ["open-stock-sku", "coupon-promo", "upload-promo", "email", "sms", "whatsapp", "general-web"],
  "product-marketing": ["open-stock-sku", "coupon-promo", "upload-promo", "general-web"],
  promotions: ["coupon-promo", "upload-promo", "general-web"],
  "email-marketing": ["email", "sms", "whatsapp", "general-web"],
  creative: ["email", "sms", "whatsapp", "general-web"],
  operations: ["open-stock-sku", "upload-promo", "general-web"],
  admin: ["open-stock-sku", "coupon-promo", "upload-promo", "email", "sms", "whatsapp", "general-web", "grow"],
};

export function sanitizeUserProfile(value: unknown): UserProfilePreferences {
  if (!value || typeof value !== "object") return DEFAULT_USER_PROFILE;

  const candidate = value as Partial<UserProfilePreferences>;
  const department =
    typeof candidate.department === "string" && DEPARTMENT_IDS.has(candidate.department)
      ? (candidate.department as DepartmentId)
      : "";

  return {
    name: typeof candidate.name === "string" ? candidate.name : "",
    email: typeof candidate.email === "string" ? candidate.email : "",
    department,
  };
}

export function getDepartmentLabel(departmentId: DepartmentId | "") {
  return DEPARTMENTS.find((department) => department.id === departmentId)?.label ?? "";
}

export function getVisibleWorkItemTypeIds(departmentId: DepartmentId | "") {
  if (!departmentId) {
    return WORK_ITEM_TYPE_IDS.filter((id) => id !== "grow");
  }

  return WORK_ITEM_DEPARTMENT_ACCESS[departmentId];
}
