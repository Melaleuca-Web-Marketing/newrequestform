export const DEFAULT_WORK_REQUEST_DEPARTMENT = "Web Marketing";

export const WORK_REQUEST_COUNTRIES = [
  "United States",
  "Canada",
  "United States \\ Canada",
  "All Countries",
  "All Countries (Excluding China)",
  "Australia",
  "Australia \\ New Zealand",
  "Austria",
  "China",
  "Europe",
  "Germany",
  "Hong Kong",
  "Ireland",
  "Japan",
  "Korea",
  "Lithuania",
  "Malaysia",
  "Malaysia \\ Singapore",
  "Mexico",
  "Netherlands",
  "New Zealand",
  "North America",
  "Philippines",
  "Poland",
  "Singapore",
  "Taiwan",
  "Taiwan \\ Hong Kong",
  "United Kingdom",
] as const;

export type WorkRequestCountry = (typeof WORK_REQUEST_COUNTRIES)[number];

export const WORK_REQUEST_DEPARTMENTS = [
  "Administrative",
  "Customer Care",
  "Finance",
  "Human Resources",
  "Information Technology",
  "Legal",
  "Marketing",
  "Operations",
  "Research and Development",
  "Riverbend",
  "Sales",
  "SEO",
  "Services",
  "Web Marketing",
] as const;

export type WorkRequestDepartment = (typeof WORK_REQUEST_DEPARTMENTS)[number];

export function getWorkRequestCountryOptions(currentCountry?: string | null) {
  const trimmedCountry = currentCountry?.trim();

  if (
    trimmedCountry &&
    !WORK_REQUEST_COUNTRIES.some((country) => country === trimmedCountry)
  ) {
    return [...WORK_REQUEST_COUNTRIES, trimmedCountry];
  }

  return WORK_REQUEST_COUNTRIES;
}

export const WORK_REQUEST_CHANNELS = [
  "Business Center",
  "Communications",
  "Grow",
  "Mobile Shopping App",
  "Product Store",
  "Riverbend",
] as const;

export type WorkRequestChannel = (typeof WORK_REQUEST_CHANNELS)[number];

export function getWorkRequestDepartmentOptions(
  currentDepartment?: string | null
) {
  const trimmedDepartment = currentDepartment?.trim();

  if (
    trimmedDepartment &&
    !WORK_REQUEST_DEPARTMENTS.some(
      (department) => department === trimmedDepartment
    )
  ) {
    return [...WORK_REQUEST_DEPARTMENTS, trimmedDepartment];
  }

  return WORK_REQUEST_DEPARTMENTS;
}
