"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { FlagLabel } from "@/components/ui/flag-label";
import { getMarketFlag } from "@/lib/flags";
import { cn } from "@/lib/utils";

export const COMMUNICATION_MARKETS = [
  {
    market: "US",
    shortLabel: "US",
    label: "United States",
    cultures: [
      { code: "en-US", label: "English" },
      { code: "es-US", label: "Spanish" },
    ],
  },
  {
    market: "CA",
    shortLabel: "CA",
    label: "Canada",
    cultures: [
      { code: "en-CA", label: "English" },
      { code: "fr-CA", label: "French" },
    ],
  },
  {
    market: "MX",
    shortLabel: "MX",
    label: "Mexico",
    cultures: [{ code: "es-MX", label: "Spanish" }],
  },
] as const;

type MarketLanguageSelectorProps = {
  markets: string[];
  cultures: string[];
  onChange: (next: { markets: string[]; cultures: string[] }) => void;
  className?: string;
  description?: string;
  availableMarkets?: string[];
  lockedMarkets?: string[];
  compact?: boolean;
};

function orderedValues(values: string[], order: readonly string[]) {
  const unique = Array.from(new Set(values.filter(Boolean)));
  return [
    ...order.filter((value) => unique.includes(value)),
    ...unique.filter((value) => !order.includes(value)),
  ];
}

export function normalizeCommunicationMarkets(markets: string[]) {
  return orderedValues(
    markets,
    COMMUNICATION_MARKETS.map((item) => item.market)
  );
}

export function normalizeCommunicationCultures(cultures: string[]) {
  return orderedValues(
    cultures,
    COMMUNICATION_MARKETS.reduce<string[]>((codes, item) => {
      codes.push(...item.cultures.map((culture) => culture.code));
      return codes;
    }, [])
  );
}

export function MarketLanguageSelector({
  markets,
  cultures,
  onChange,
  className,
  description = "Select the market, then choose the language versions needed for that market.",
  availableMarkets,
  lockedMarkets = [],
  compact = false,
}: MarketLanguageSelectorProps) {
  const selectedMarkets = new Set(markets);
  const selectedCultures = new Set(cultures);
  const visibleMarkets = availableMarkets
    ? COMMUNICATION_MARKETS.filter((item) => availableMarkets.includes(item.market))
    : COMMUNICATION_MARKETS;
  const lockedMarketSet = new Set(lockedMarkets);
  const [compactExpanded, setCompactExpanded] = useState(!compact);

  function setNext(nextMarkets: string[], nextCultures: string[]) {
    onChange({
      markets: normalizeCommunicationMarkets(nextMarkets),
      cultures: normalizeCommunicationCultures(nextCultures),
    });
  }

  function toggleMarket(market: string, cultureCodes: string[]) {
    if (lockedMarketSet.has(market)) return;
    if (selectedMarkets.has(market)) {
      setNext(
        markets.filter((value) => value !== market),
        cultures.filter((value) => !cultureCodes.includes(value))
      );
      return;
    }

    setNext([...markets, market], [...cultures, ...cultureCodes]);
  }

  function toggleCulture(market: string, cultureCode: string) {
    if (lockedMarketSet.has(market)) return;
    if (selectedCultures.has(cultureCode)) {
      setNext(markets, cultures.filter((value) => value !== cultureCode));
      return;
    }

    setNext(selectedMarkets.has(market) ? markets : [...markets, market], [...cultures, cultureCode]);
  }

  const selectorContent = (
    <div className={cn("space-y-3", className)}>
      <div>
        <h2 className="text-base font-semibold">Markets &amp; Languages</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="grid gap-3">
        {visibleMarkets.map((item) => {
          const checked = selectedMarkets.has(item.market);
          const selectedLanguageCount = item.cultures.filter((culture) => selectedCultures.has(culture.code)).length;
          const locked = lockedMarketSet.has(item.market);

          return (
            <div
              key={item.market}
              className={cn(
                "rounded-lg border p-3 transition-colors",
                checked ? "border-primaryCol bg-primaryCol/5" : "bg-background",
                locked && "bg-muted/50"
              )}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() =>
                    toggleMarket(
                      item.market,
                      item.cultures.map((culture) => culture.code)
                    )
                  }
                  className="flex min-w-0 items-center gap-3 text-left"
                  aria-pressed={checked}
                  disabled={locked}
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border",
                      checked ? "border-primaryCol bg-primaryCol text-white" : "bg-muted text-transparent"
                    )}
                  >
                    <Check className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      <FlagLabel flag={getMarketFlag(item.market)}>
                        {item.shortLabel} - {item.label}
                      </FlagLabel>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {locked
                        ? "Locked to this request type for now"
                        : checked
                        ? `${selectedLanguageCount} of ${item.cultures.length} language${item.cultures.length === 1 ? "" : "s"} selected`
                        : "Not included"}
                    </span>
                  </span>
                </button>
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {item.cultures.map((culture) => {
                    const cultureChecked = selectedCultures.has(culture.code);
                    return (
                      <button
                        key={culture.code}
                        type="button"
                        onClick={() => toggleCulture(item.market, culture.code)}
                        disabled={locked}
                        className={cn(
                          "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
                          cultureChecked
                            ? "border-primaryCol bg-primaryCol text-white"
                            : "border-border bg-background text-foreground hover:bg-muted",
                          locked && "cursor-not-allowed opacity-70 hover:bg-background"
                        )}
                        aria-pressed={cultureChecked}
                      >
                        {culture.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (!compact) return selectorContent;

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Markets &amp; Languages</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {markets.length} market{markets.length === 1 ? "" : "s"} selected · {cultures.length} language{cultures.length === 1 ? "" : "s"} selected
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCompactExpanded((value) => !value)}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
          aria-expanded={compactExpanded}
        >
          {compactExpanded ? "Hide options" : "Edit"}
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", compactExpanded && "rotate-180")} />
        </button>
      </div>
      <MarketLanguageSummary markets={markets} cultures={cultures} />
      <div className={cn(!compactExpanded && "hidden")}>{selectorContent}</div>
    </div>
  );
}

export function MarketLanguageSummary({
  markets,
  cultures,
  className,
}: {
  markets: string[];
  cultures: string[];
  className?: string;
}) {
  const marketSet = new Set(markets);
  const cultureSet = new Set(cultures);
  const visibleMarkets = COMMUNICATION_MARKETS.filter(
    (item) => marketSet.has(item.market) || item.cultures.some((culture) => cultureSet.has(culture.code))
  );

  if (visibleMarkets.length === 0) return null;

  return (
    <div className={cn("grid gap-2 sm:grid-cols-3", className)}>
      {visibleMarkets.map((item) => {
        const selectedLanguages = item.cultures.filter((culture) => cultureSet.has(culture.code));
        return (
          <div key={item.market} className="rounded-md border bg-background p-2">
            <div className="text-xs font-semibold">
              <FlagLabel flag={getMarketFlag(item.market)}>
                {item.shortLabel} - {item.label}
              </FlagLabel>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {selectedLanguages.length > 0 ? (
                selectedLanguages.map((culture) => (
                  <span key={culture.code} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                    {culture.label}
                  </span>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">No languages selected</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
