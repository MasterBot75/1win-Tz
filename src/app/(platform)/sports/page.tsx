import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { getCompetitionsList, getMatches } from "@/lib/sports/queries";
import { MatchCard } from "@/components/sportsbook/MatchCard";

export const dynamic = "force-dynamic";

const EXPANSION_SPORTS = [
  { slug: "basketball", name: "Basketball", icon: "🏀", desc: "NBA, EuroLeague & FIBA feeds ready via multi-sport adapter." },
  { slug: "tennis", name: "Tennis", icon: "🎾", desc: "ATP, WTA & Grand Slam in-play markets scheduled post-football launch." },
  { slug: "volleyball", name: "Volleyball", icon: "🏐", desc: "International & African championship feeds planned for Phase 2 expansion." },
  { slug: "hockey", name: "Ice Hockey", icon: "🏒", desc: "NHL & KHL markets supported by provider-agnostic schema." },
  { slug: "esports", name: "Esports", icon: "🎮", desc: "CS2, Dota 2 & League of Legends feeds awaiting authorized data license." },
];

export default async function SportsPage({
  searchParams,
}: {
  searchParams: Promise<{ sport?: string }>;
}) {
  const sp = await searchParams;
  const activeSport = sp.sport || "football";
  const [matches, competitions] = await Promise.all([
    getMatches({ status: "active", onlyWithMarkets: true, limit: 20 }),
    getCompetitionsList(),
  ]);
  const selectedExpansion = EXPANSION_SPORTS.find((s) => s.slug === activeSport);

  return (
    <div className="space-y-5">
      {selectedExpansion && (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-sm font-black text-amber-300">
            <span>{selectedExpansion.icon}</span>
            <span>{selectedExpansion.name} — Planned Multi-Sport Expansion</span>
          </div>
          <p className="mt-1 text-xs text-[#CBD5E1]">
            {selectedExpansion.desc} 1WIN TZ does not invent fake fixtures or odds; Football is the
            active launch sport in Demo Mode.
          </p>
        </section>
      )}

      <section className="rounded-2xl border border-[#1A3B4E] bg-[#0E2431] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0075FF]/15 px-2.5 py-1 text-[10px] font-black text-[#38BDF8]">
              <CheckCircle2 className="h-3 w-3" /> PRIMARY LAUNCH SPORT
            </span>
            <h1 className="mt-2 text-xl font-black text-white">⚽ Football Sportsbook</h1>
            <p className="mt-1 text-xs text-[#8EA8B8]">
              {competitions.length} competitions configured including English Premier League,
              UEFA Champions League, La Liga, Serie A, Bundesliga &amp; CAF tournaments.
            </p>
          </div>
          <Link
            href="/football"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0075FF] px-4 py-2.5 text-xs font-black text-white hover:bg-[#1A88FF]"
          >
            Open Full Football Hub <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-sm font-black text-white">Top Active Football Fixtures</h2>
        {matches.slice(0, 5).map((m) => (
          <MatchCard key={m.id} match={m} />
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-white">Upcoming Sports Verticals</h2>
          <span className="text-[11px] text-[#8EA8B8]">
            No fabricated odds — activated once authorized feeds are connected
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {EXPANSION_SPORTS.map((sp) => (
            <Link
              key={sp.slug}
              href={`/sports?sport=${sp.slug}`}
              className={`block rounded-xl border p-4 transition ${
                activeSport === sp.slug
                  ? "border-[#0075FF] bg-[#13203C]"
                  : "border-[#1A3B4E] bg-[#0E2431] hover:border-[#2C4270]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xl">{sp.icon}</span>
                <span className="inline-flex items-center gap-1 rounded bg-white/5 px-2 py-0.5 text-[10px] font-bold text-[#9FB0CC]">
                  <Clock className="h-3 w-3" /> Planned Feed
                </span>
              </div>
              <h3 className="mt-2 text-sm font-extrabold text-white">{sp.name}</h3>
              <p className="mt-1 text-xs text-[#8EA8B8]">{sp.desc}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
