import type { Market } from "@/lib/cultures";

export type FlagInfo = {
  src: string;
  label: string;
};

const MARKET_FLAGS: Record<Market, FlagInfo> = {
  US: { src: "/flags/enus.png", label: "United States" },
  CA: { src: "/flags/enca.png", label: "Canada" },
  MX: { src: "/flags/esmx.png", label: "Mexico" },
  GB: { src: "/flags/engb.png", label: "United Kingdom" },
  IE: { src: "/flags/enie.png", label: "Ireland" },
  NL: { src: "/flags/nlnl.png", label: "Netherlands" },
  DE: { src: "/flags/dede.png", label: "Germany" },
  PL: { src: "/flags/plpl.png", label: "Poland" },
  LT: { src: "/flags/ltlt.png", label: "Lithuania" },
};

const CULTURE_MARKETS: Record<string, Market> = {
  enUS: "US",
  esUS: "US",
  "en-US": "US",
  "es-US": "US",
  enCA: "CA",
  frCA: "CA",
  "en-CA": "CA",
  "fr-CA": "CA",
  esMX: "MX",
  "es-MX": "MX",
  enGB: "GB",
  "en-GB": "GB",
  enIE: "IE",
  "en-IE": "IE",
  nlNL: "NL",
  "nl-NL": "NL",
  deDE: "DE",
  "de-DE": "DE",
  plPL: "PL",
  "pl-PL": "PL",
  ltLT: "LT",
  "lt-LT": "LT",
};

const WORK_REQUEST_COUNTRY_MARKETS: Record<string, Market> = {
  Canada: "CA",
  Germany: "DE",
  Ireland: "IE",
  Lithuania: "LT",
  Mexico: "MX",
  Netherlands: "NL",
  Poland: "PL",
  "United Kingdom": "GB",
  "United States": "US",
};

export function getMarketFlag(market: string | null | undefined) {
  if (!market) return null;
  return MARKET_FLAGS[market as Market] ?? null;
}

export function getCultureFlag(culture: string | null | undefined) {
  if (!culture) return null;
  return getMarketFlag(CULTURE_MARKETS[culture]);
}

export function getWorkRequestCountryFlag(country: string | null | undefined) {
  if (!country) return null;
  return getMarketFlag(WORK_REQUEST_COUNTRY_MARKETS[country]);
}
