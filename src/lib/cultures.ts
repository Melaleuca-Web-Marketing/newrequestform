export const CULTURE_CODES = {
  EN_US: "en-US",
  ES_US: "es-US",
  EN_CA: "en-CA",
  FR_CA: "fr-CA",
  ES_MX: "es-MX",
  EN_GB: "en-GB",
  EN_IE: "en-IE",
  NL_NL: "nl-NL",
  DE_DE: "de-DE",
  PL_PL: "pl-PL",
  LT_LT: "lt-LT",
} as const;

export type CultureCode = (typeof CULTURE_CODES)[keyof typeof CULTURE_CODES];

export const PRESET_GROUPS: Record<string, CultureCode[]> = {
  US:  [CULTURE_CODES.EN_US, CULTURE_CODES.ES_US],
  CAN: [CULTURE_CODES.EN_CA, CULTURE_CODES.FR_CA],
  MX:  [CULTURE_CODES.ES_MX],
  EU:  [CULTURE_CODES.EN_GB, CULTURE_CODES.EN_IE, CULTURE_CODES.NL_NL, CULTURE_CODES.DE_DE, CULTURE_CODES.PL_PL, CULTURE_CODES.LT_LT],
  GB:  [CULTURE_CODES.EN_GB],
};

export const CULTURE_LABELS: Record<CultureCode, string> = {
  "en-US": "English (US)",
  "es-US": "Spanish (US)",
  "en-CA": "English (Canada)",
  "fr-CA": "French (Canada)",
  "es-MX": "Spanish (Mexico)",
  "en-GB": "English (UK)",
  "en-IE": "English (Ireland)",
  "nl-NL": "Dutch (Netherlands)",
  "de-DE": "German (Germany)",
  "pl-PL": "Polish (Poland)",
  "lt-LT": "Lithuanian (Lithuania)",
};

export const MARKET_LABELS: Record<string, string> = {
  US: "United States",
  CA: "Canada",
  MX: "Mexico",
  GB: "United Kingdom",
  IE: "Ireland",
  NL: "Netherlands",
  DE: "Germany",
  PL: "Poland",
  LT: "Lithuania",
};

export const ALL_MARKETS = ["US", "CA", "MX", "GB", "IE", "NL", "DE", "PL", "LT"] as const;
export type Market = (typeof ALL_MARKETS)[number];

export function expandCultures(input: string[]): CultureCode[] {
  const out = new Set<CultureCode>();
  for (const item of input) {
    const key = item.toUpperCase();
    if (PRESET_GROUPS[key]) {
      PRESET_GROUPS[key].forEach((c) => out.add(c));
    } else {
      out.add(item as CultureCode);
    }
  }
  return [...out];
}
