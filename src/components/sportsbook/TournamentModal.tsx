"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Globe, Search, X } from "lucide-react";
import type { CompetitionDTO, MatchDTO } from "@/types/sportsbook";
import { cn } from "@/lib/utils";

export type TimeWindowKey = "all" | "1h" | "2h" | "4h" | "6h" | "12h" | "24h" | "3d";

const TIME_WINDOWS: Array<{ key: TimeWindowKey; label: string; hours: number | null }> = [
  { key: "all", label: "All", hours: null },
  { key: "1h", label: "1h", hours: 1 },
  { key: "2h", label: "2h", hours: 2 },
  { key: "4h", label: "4h", hours: 4 },
  { key: "6h", label: "6h", hours: 6 },
  { key: "12h", label: "12h", hours: 12 },
  { key: "24h", label: "24h", hours: 24 },
  { key: "3d", label: "3d", hours: 72 },
];

// Top football countries appear in the exact 1win order (with Tanzania & Africa close to top)
const FEATURED_COUNTRY_ORDER = [
  "Tanzania",
  "England",
  "Spain",
  "Italy",
  "Germany",
  "France",
  "Europe",
  "World",
  "Africa",
  "Turkey",
  "Portugal",
  "Netherlands",
  "Belgium",
  "Scotland",
  "Brazil",
  "Argentina",
  "Greece",
  "Russia",
  "Asia",
];

interface TournamentModalProps {
  open: boolean;
  onClose: () => void;
  matches: MatchDTO[];
  timeWindow: TimeWindowKey;
  onTimeWindowChange: (tw: TimeWindowKey) => void;
  selectedCountry: string | null;
  selectedCompetition: string;
  onSelectTop: () => void;
  onSelectCountry: (countryName: string) => void;
  onSelectCompetition: (slug: string, countryName?: string | null) => void;
}

export function filterMatchesByTimeWindow(matches: MatchDTO[], tw: TimeWindowKey): MatchDTO[] {
  const spec = TIME_WINDOWS.find((t) => t.key === tw);
  if (!spec || spec.hours === null) return matches;
  const now = Date.now();
  const maxMs = now + spec.hours * 3600 * 1000;
  return matches.filter((m) => {
    if (m.status === "live" || m.status === "halftime") return true;
    const ko = new Date(m.kickoffAt).getTime();
    return ko <= maxMs;
  });
}

export function TournamentModal({
  open,
  onClose,
  matches,
  timeWindow,
  onTimeWindowChange,
  selectedCountry,
  selectedCompetition,
  onSelectTop,
  onSelectCountry,
  onSelectCompetition,
}: TournamentModalProps) {
  const [drillCountry, setDrillCountry] = useState<string | null>(selectedCountry);
  const [query, setQuery] = useState("");

  const windowMatches = useMemo(
    () => filterMatchesByTimeWindow(matches, timeWindow),
    [matches, timeWindow]
  );

  // Build country directory with flagUrl, match counts, and leagues inside each country
  const countriesList = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        code: string;
        flagUrl: string | null;
        count: number;
        leagues: Map<string, { comp: CompetitionDTO; count: number }>;
      }
    >();

    for (const m of windowMatches) {
      const cName = m.competition.countryName || "World";
      let entry = map.get(cName);
      if (!entry) {
        entry = {
          name: cName,
          code: m.competition.countryCode,
          flagUrl: m.competition.flagUrl || null,
          count: 0,
          leagues: new Map(),
        };
        map.set(cName, entry);
      }
      if (!entry.flagUrl && m.competition.flagUrl) {
        entry.flagUrl = m.competition.flagUrl;
      }
      entry.count += 1;

      const lEntry = entry.leagues.get(m.competition.slug);
      if (lEntry) {
        lEntry.count += 1;
      } else {
        entry.leagues.set(m.competition.slug, { comp: m.competition, count: 1 });
      }
    }

    const q = query.trim().toLowerCase();
    return Array.from(map.values())
      .filter((c) => {
        if (!q) return true;
        if (c.name.toLowerCase().includes(q)) return true;
        return Array.from(c.leagues.values()).some((l) =>
          l.comp.name.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ai = FEATURED_COUNTRY_ORDER.indexOf(a.name);
        const bi = FEATURED_COUNTRY_ORDER.indexOf(b.name);
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        if (b.count !== a.count) return b.count - a.count;
        return a.name.localeCompare(b.name);
      });
  }, [windowMatches, query]);

  const activeCountryObj = useMemo(
    () => (drillCountry ? countriesList.find((c) => c.name === drillCountry) || null : null),
    [countriesList, drillCountry]
  );

  const activeCountryLeagues = useMemo(() => {
    if (!activeCountryObj) return [];
    const q = query.trim().toLowerCase();
    return Array.from(activeCountryObj.leagues.values())
      .filter((l) => !q || l.comp.name.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.comp.priority !== b.comp.priority) return a.comp.priority - b.comp.priority;
        return b.count - a.count;
      });
  }, [activeCountryObj, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Dark Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Exact 1win Centered Tournament / Country Picker Modal */}
      <div className="relative z-10 flex max-h-[85vh] w-full max-w-[390px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0D2533] shadow-2xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
          <button
            type="button"
            onClick={() => {
              if (drillCountry) {
                setDrillCountry(null);
              } else {
                onClose();
              }
            }}
            aria-label={drillCountry ? "Back to countries" : "Close"}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-[#163648] hover:text-white"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
          </button>

          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            {activeCountryObj ? (
              <>
                {activeCountryObj.flagUrl ? (
                  <img
                    src={activeCountryObj.flagUrl}
                    alt={activeCountryObj.name}
                    className="h-5 w-5 rounded-full object-cover ring-1 ring-white/15"
                  />
                ) : (
                  <Globe className="h-4 w-4 text-[#38BDF8]" />
                )}
                <span>{activeCountryObj.name}</span>
              </>
            ) : (
              <>
                <span>⚽</span>
                <span>Football</span>
                <span className="rounded-full bg-[#163648] px-2 py-0.5 text-[10px] font-bold text-[#8EA8B8]">
                  {countriesList.length} countries
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tournament modal"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#9AB4C3] transition hover:bg-[#163648] hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Time Window Pills (All, 1h, 2h, 4h, 6h, 12h, 24h, 3d) */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-4 pb-3">
          {TIME_WINDOWS.map((tw) => (
            <button
              key={tw.key}
              type="button"
              onClick={() => onTimeWindowChange(tw.key)}
              className={cn(
                "shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold transition",
                timeWindow === tw.key
                  ? "bg-[#356380] text-white shadow-xs"
                  : "bg-[#133142] text-[#9AB4C3] hover:bg-[#193D52] hover:text-white"
              )}
            >
              {tw.label}
            </button>
          ))}
        </div>

        {/* Quick Country / League Search */}
        <div className="px-4 pb-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7F9CAC]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={drillCountry ? `Search leagues in ${drillCountry}...` : "Search country or league..."}
              className="w-full rounded-xl border border-white/[0.08] bg-[#091C27] py-2 pr-3 pl-8 text-xs text-white placeholder-[#7F9CAC] outline-none focus:border-[#0075FF]"
            />
          </div>
        </div>

        {/* Body List: Countries OR Drilled-In Country Leagues */}
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          {!activeCountryObj ? (
            <div className="space-y-1">
              {/* Highlighted "Top" Row */}
              <button
                type="button"
                onClick={() => {
                  onSelectTop();
                  onClose();
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-extrabold transition",
                  selectedCompetition === "all" && !selectedCountry
                    ? "bg-[#356380] text-white"
                    : "bg-[#193A4D] text-white hover:bg-[#234C63]"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF5E3A] text-white">
                    <Flame className="h-3.5 w-3.5 fill-current" />
                  </span>
                  <span>Top</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-[#D6E6F0]">
                  <span className="tabular-nums">{windowMatches.length}</span>
                  <ChevronRight className="h-4 w-4 opacity-70" />
                </span>
              </button>

              {/* All Countries With Circular Flags & Match Counts */}
              <div className="mt-1.5 divide-y divide-white/[0.05] overflow-hidden rounded-xl bg-[#102B3B]">
                {countriesList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#8EA8B8]">
                    No matches in this time window. Try selecting &ldquo;All&rdquo;.
                  </div>
                ) : (
                  countriesList.map((c) => {
                    const isSelected = selectedCountry === c.name && selectedCompetition === "all";
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          if (c.leagues.size === 1) {
                            const onlyLeague = Array.from(c.leagues.values())[0];
                            onSelectCompetition(onlyLeague.comp.slug, c.name);
                            onClose();
                          } else {
                            setDrillCountry(c.name);
                          }
                        }}
                        className={cn(
                          "flex w-full items-center justify-between px-3 py-2.5 text-left transition",
                          isSelected
                            ? "bg-[#1B4258] text-white"
                            : "text-[#E6F1F7] hover:bg-[#16374A]"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          {c.flagUrl ? (
                            <img
                              src={c.flagUrl}
                              alt={c.name}
                              className="h-5 w-5 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                            />
                          ) : (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1C465E] text-[#38BDF8]">
                              <Globe className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <span className="truncate text-[13px] font-bold">{c.name}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-xs font-bold text-[#9AB4C3]">
                          <span className="tabular-nums">{c.count}</span>
                          <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {/* Select All Matches In This Country */}
              <button
                type="button"
                onClick={() => {
                  onSelectCountry(activeCountryObj.name);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-xl bg-[#193A4D] px-3 py-2.5 text-left text-[13px] font-extrabold text-white transition hover:bg-[#234C63]"
              >
                <span>All {activeCountryObj.name}</span>
                <span className="flex items-center gap-2 text-xs text-[#D6E6F0]">
                  <span className="tabular-nums">{activeCountryObj.count}</span>
                  <ChevronRight className="h-4 w-4 opacity-70" />
                </span>
              </button>

              {/* Country's Leagues With Official League Logos */}
              <div className="divide-y divide-white/[0.05] overflow-hidden rounded-xl bg-[#102B3B]">
                {activeCountryLeagues.map(({ comp, count }) => (
                  <button
                    key={comp.slug}
                    type="button"
                    onClick={() => {
                      onSelectCompetition(comp.slug, activeCountryObj.name);
                      onClose();
                    }}
                    className={cn(
                      "flex w-full items-center justify-between px-3 py-2.5 text-left transition",
                      selectedCompetition === comp.slug
                        ? "bg-[#0075FF] text-white"
                        : "text-[#E6F1F7] hover:bg-[#16374A]"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {comp.logoUrl ? (
                        <img
                          src={comp.logoUrl}
                          alt={comp.name}
                          className="h-5 w-5 shrink-0 rounded-full bg-white p-0.5 object-contain"
                        />
                      ) : (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1C465E] text-[10px]">
                          ⚽
                        </span>
                      )}
                      <span className="truncate text-[13px] font-bold">{comp.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs font-bold opacity-80">
                      <span className="tabular-nums">{count}</span>
                      <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
