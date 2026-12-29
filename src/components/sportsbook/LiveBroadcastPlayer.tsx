"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, Radio, Tv, Volume2, VolumeX } from "lucide-react";
import type { MatchDTO } from "@/types/sportsbook";
import { TeamBadge } from "./TeamBadge";
import { cn } from "@/lib/utils";

export interface AuthorizedStreamFeed {
  label: string; // e.g. "CH 1", "CH 2"
  url: string; // Authorized HLS (.m3u8), MP4, or official YouTube Live URL
  type?: "hls" | "mp4" | "youtube";
}

interface LiveBroadcastPlayerProps {
  match: MatchDTO;
  /** Optional authorized/licensed broadcast streams attached by admin/manager */
  streams?: AuthorizedStreamFeed[];
}

function formatHudTimestamp(): string {
  const now = new Date();
  const datePart = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Dar_es_Salaam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const timePart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return `${datePart} ${timePart}`;
}

function shortLabel(name: string): string {
  const clean = name.trim();
  if (clean.length <= 13) return clean.toUpperCase();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}. ${parts.slice(1).join(" ")}`.slice(0, 14).toUpperCase();
  }
  return clean.slice(0, 13).toUpperCase();
}

function extractYouTubeEmbedUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}?autoplay=1&rel=0`;
      if (u.pathname.startsWith("/embed/")) return raw;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.slice(1);
      if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Exact 1win-style Live Broadcast Stage (16:9):
 * - Top broadcast HUD overlay with match ID, team crests, score pill, minute badge,
 *   live timestamp, and dynamic action ticker ("ATTACK: ...").
 * - Plays authorized HLS/MP4/YouTube streams with CH 1 / CH 2 / CH 3 switcher when provided.
 * - Falls back to a sleek animated 2D live football pitch tracker synced to live score,
 *   clock, stats, and events — zero unlicensed scraping or piracy.
 */
export function LiveBroadcastPlayer({ match, streams = [] }: LiveBroadcastPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [activeChannel, setActiveChannel] = useState(0);
  const [muted, setMuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const [hudTime, setHudTime] = useState<string>(() => formatHudTimestamp());
  const [phaseTick, setPhaseTick] = useState(0);

  const isLive = match.status === "live" || match.status === "halftime";
  const isFinished = match.status === "finished";
  const isScheduled = !isLive && !isFinished;
  const activeStream = streams[activeChannel] || null;

  // Update broadcast clock timestamp every 30s
  useEffect(() => {
    const t = window.setInterval(() => setHudTime(formatHudTimestamp()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // Gentle live pitch ball/attack animation cadence (every 4.2s while match is live)
  useEffect(() => {
    if (match.status !== "live") return;
    const t = window.setInterval(() => setPhaseTick((n) => n + 1), 4200);
    return () => window.clearInterval(t);
  }, [match.status]);

  // Reset stream error when switching channels
  useEffect(() => {
    setStreamError(false);
  }, [activeChannel, activeStream?.url]);

  // Attach native HLS / MP4 playback
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStream) return;
    const yt = extractYouTubeEmbedUrl(activeStream.url);
    if (yt) return;
    video.src = activeStream.url;
    video.muted = muted;
    void video.play().catch(() => {});
  }, [activeStream, muted]);

  // Sync fullscreen state
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  function toggleFullscreen() {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void containerRef.current.requestFullscreen?.().catch(() => {});
    }
  }

  // Derive realistic attacking side & pitch ball coordinates from live stats/events/tick
  const pitchState = useMemo(() => {
    const latestEvent = match.events && match.events.length > 0 ? match.events[match.events.length - 1] : null;
    const homePoss = match.stats?.possession?.[0] ?? 52;
    const attackBiasHome =
      match.stats?.dangerousAttacks
        ? match.stats.dangerousAttacks[0] >= match.stats.dangerousAttacks[1]
        : homePoss >= 50;

    if (match.status === "halftime") {
      return {
        ticker: "HALF TIME",
        accent: "text-amber-300",
        side: "mid" as const,
        ballX: 50,
        ballY: 50,
        zone: "Center Circle",
      };
    }
    if (isFinished) {
      return {
        ticker: "FULL TIME",
        accent: "text-[#CFE0EA]",
        side: "mid" as const,
        ballX: 50,
        ballY: 50,
        zone: "Match Ended",
      };
    }
    if (isScheduled) {
      return {
        ticker: "KICKOFF SOON",
        accent: "text-[#7FB8FF]",
        side: "mid" as const,
        ballX: 50,
        ballY: 50,
        zone: "Pre-Match",
      };
    }

    // Rotate smoothly between attacking, dangerous attack, and midfield possession
    const cycle = phaseTick % 4;
    const isHomeTurn =
      cycle === 0
        ? attackBiasHome
        : cycle === 1
        ? !attackBiasHome
        : cycle === 2
        ? attackBiasHome
        : !attackBiasHome;

    if (latestEvent && latestEvent.eventType === "goal" && cycle === 0) {
      const teamName =
        latestEvent.teamSide === "home" ? match.homeTeam.name : match.awayTeam.name;
      return {
        ticker: `GOAL: ${shortLabel(teamName)} (${latestEvent.minute}')`,
        accent: "text-[#1ED760]",
        side: latestEvent.teamSide === "home" ? ("home" as const) : ("away" as const),
        ballX: latestEvent.teamSide === "home" ? 91 : 9,
        ballY: 50,
        zone: latestEvent.playerName,
      };
    }

    const activeTeam = isHomeTurn ? match.homeTeam.name : match.awayTeam.name;
    const isDangerous = cycle === 0 || cycle === 2;
    const ballX = isHomeTurn ? (isDangerous ? 82 : 66) : isDangerous ? 18 : 34;
    const ballY = [38, 60, 46, 54][phaseTick % 4];

    return {
      ticker: `${isDangerous ? "DANGEROUS ATTACK" : "ATTACK"}: ${shortLabel(activeTeam)}`,
      accent: "text-[#FACC15]",
      side: isHomeTurn ? ("home" as const) : ("away" as const),
      ballX,
      ballY,
      zone: isDangerous ? "Final Third" : "Midfield",
    };
  }, [match, phaseTick, isFinished, isScheduled]);

  const minuteBadge =
    match.status === "halftime"
      ? "HT"
      : isFinished
      ? "FT"
      : isScheduled
      ? "NS"
      : `${match.clockMinute ?? 1}'`;

  const youtubeEmbed = activeStream ? extractYouTubeEmbedUrl(activeStream.url) : null;
  const showVideo = Boolean(activeStream && !streamError);
  const matchRefCode = `1W-${String(match.id).padStart(6, "0")}`;

  return (
    <div
      ref={containerRef}
      className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-[#06131B] ring-1 ring-white/[0.08] shadow-xl select-none"
    >
      {/* Background: Authorized Video Stream OR Animated 2D Stadium Broadcast Pitch */}
      {showVideo && youtubeEmbed ? (
        <iframe
          src={youtubeEmbed}
          title={`${match.homeTeam.name} vs ${match.awayTeam.name} live broadcast`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          className="h-full w-full border-0"
        />
      ) : showVideo ? (
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted={muted}
          controls={false}
          onError={() => setStreamError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        /* ================= ANIMATED 2D BROADCAST STADIUM PITCH ================= */
        <div className="relative h-full w-full overflow-hidden bg-[#0E3A24]">
          {/* Stadium Atmosphere & Floodlight Gradient */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 90% 70% at 50% 45%, #1E6D3B 0%, #134C2B 55%, #072013 100%)",
            }}
          />
          {/* Perspective Crowd / Stadium Top Rim */}
          <div
            className="absolute inset-x-0 top-0 h-[18%]"
            style={{
              background:
                "linear-gradient(180deg, rgba(5,12,18,0.92) 0%, rgba(12,26,34,0.68) 65%, transparent 100%)",
            }}
          />

          {/* Mowed Grass Stripes */}
          <div className="absolute inset-0 flex opacity-25">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className={cn("h-full flex-1", i % 2 === 0 ? "bg-black/25" : "bg-white/10")}
              />
            ))}
          </div>

          {/* Crisp SVG Football Pitch Lines */}
          <svg
            viewBox="0 0 1000 560"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full opacity-55"
            aria-hidden="true"
          >
            {/* Outer touchlines */}
            <rect x="40" y="95" width="920" height="425" rx="4" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            {/* Halfway line & center circle */}
            <line x1="500" y1="95" x2="500" y2="520" stroke="#FFFFFF" strokeWidth="2.5" />
            <circle cx="500" cy="307" r="68" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <circle cx="500" cy="307" r="5" fill="#FFFFFF" />
            {/* Left penalty box & goal */}
            <rect x="40" y="190" width="145" height="235" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="40" y="250" width="52" height="115" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M185 262 A 55 55 0 0 1 185 352" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="22" y="275" width="18" height="65" fill="rgba(255,255,255,0.16)" stroke="#FFFFFF" strokeWidth="2.5" />
            {/* Right penalty box & goal */}
            <rect x="815" y="190" width="145" height="235" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="908" y="250" width="52" height="115" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M815 262 A 55 55 0 0 0 815 352" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="960" y="275" width="18" height="65" fill="rgba(255,255,255,0.16)" stroke="#FFFFFF" strokeWidth="2.5" />
          </svg>

          {/* Animated Attack Zone Highlight + Directional Arrow */}
          {isLive && pitchState.side !== "mid" && (
            <>
              <div
                className="pointer-events-none absolute top-[18%] bottom-[8%] w-[44%] transition-all duration-1000 ease-in-out"
                style={{
                  left: pitchState.side === "home" ? "50%" : "6%",
                  background:
                    pitchState.side === "home"
                      ? "linear-gradient(90deg, rgba(250,204,21,0) 0%, rgba(250,204,21,0.24) 100%)"
                      : "linear-gradient(270deg, rgba(56,189,248,0) 0%, rgba(56,189,248,0.24) 100%)",
                }}
              />
              {/* Crisp Directional Attack Vector SVG */}
              <svg
                viewBox="0 0 1000 560"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="atkGradHome" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#FACC15" stopOpacity="0" />
                    <stop offset="100%" stopColor="#FACC15" stopOpacity="0.85" />
                  </linearGradient>
                  <linearGradient id="atkGradAway" x1="1" y1="0" x2="0" y2="0">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.85" />
                  </linearGradient>
                </defs>
                {pitchState.side === "home" ? (
                  <g className="transition-opacity duration-700">
                    <line
                      x1={Math.max(480, pitchState.ballX * 10 - 190)}
                      y1={Math.max(170, Math.min(470, pitchState.ballY * 5.6))}
                      x2={Math.min(935, pitchState.ballX * 10 + 18)}
                      y2={Math.max(170, Math.min(470, pitchState.ballY * 5.6))}
                      stroke="url(#atkGradHome)"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray="14 10"
                    />
                    <polygon
                      points={`${Math.min(955, pitchState.ballX * 10 + 34)},${Math.max(170, Math.min(470, pitchState.ballY * 5.6))} ${Math.min(935, pitchState.ballX * 10 + 8)},${Math.max(170, Math.min(470, pitchState.ballY * 5.6)) - 13} ${Math.min(935, pitchState.ballX * 10 + 8)},${Math.max(170, Math.min(470, pitchState.ballY * 5.6)) + 13}`}
                      fill="#FACC15"
                      fillOpacity="0.9"
                    />
                  </g>
                ) : (
                  <g className="transition-opacity duration-700">
                    <line
                      x1={Math.min(520, pitchState.ballX * 10 + 190)}
                      y1={Math.max(170, Math.min(470, pitchState.ballY * 5.6))}
                      x2={Math.max(65, pitchState.ballX * 10 - 18)}
                      y2={Math.max(170, Math.min(470, pitchState.ballY * 5.6))}
                      stroke="url(#atkGradAway)"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray="14 10"
                    />
                    <polygon
                      points={`${Math.max(45, pitchState.ballX * 10 - 34)},${Math.max(170, Math.min(470, pitchState.ballY * 5.6))} ${Math.max(65, pitchState.ballX * 10 - 8)},${Math.max(170, Math.min(470, pitchState.ballY * 5.6)) - 13} ${Math.max(65, pitchState.ballX * 10 - 8)},${Math.max(170, Math.min(470, pitchState.ballY * 5.6)) + 13}`}
                      fill="#38BDF8"
                      fillOpacity="0.9"
                    />
                  </g>
                )}
              </svg>
            </>
          )}

          {/* Subtle Dynamic Team Radar Dots */}
          {isLive && (
            <div className="pointer-events-none absolute inset-0">
              {[
                { x: pitchState.side === "home" ? 42 : 24, y: 38 },
                { x: pitchState.side === "home" ? 56 : 36, y: 66 },
                { x: pitchState.side === "home" ? 68 : 44, y: 44 },
                { x: pitchState.side === "home" ? 77 : 52, y: 58 },
              ].map((dot, idx) => (
                <span
                  key={`h-${idx}`}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FACC15]/85 ring-2 ring-[#081922]/80 shadow-md transition-all duration-1000 ease-in-out"
                  style={{ left: `${dot.x}%`, top: `${dot.y}%` }}
                />
              ))}
              {[
                { x: pitchState.side === "away" ? 58 : 76, y: 42 },
                { x: pitchState.side === "away" ? 44 : 64, y: 68 },
                { x: pitchState.side === "away" ? 32 : 56, y: 48 },
                { x: pitchState.side === "away" ? 23 : 48, y: 60 },
              ].map((dot, idx) => (
                <span
                  key={`a-${idx}`}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#38BDF8]/85 ring-2 ring-[#081922]/80 shadow-md transition-all duration-1000 ease-in-out"
                  style={{ left: `${dot.x}%`, top: `${dot.y}%` }}
                />
              ))}
            </div>
          )}

          {/* Animated Live Ball Pulse */}
          {isLive && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-1000 ease-in-out"
              style={{ left: `${pitchState.ballX}%`, top: `${Math.max(30, Math.min(84, pitchState.ballY))}%` }}
            >
              <span className="absolute -inset-4 animate-ping rounded-full bg-white/30" />
              <span className="relative flex h-4.5 w-4.5 items-center justify-center rounded-full border-2 border-[#081922] bg-white shadow-[0_0_16px_rgba(255,255,255,0.9)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#081922]" />
              </span>
            </div>
          )}

          {/* Pre-match / Offline Message Overlay */}
          {isScheduled && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#06131B]/55 px-4 text-center backdrop-blur-[1px]">
              <Tv className="mb-2 h-8 w-8 text-[#7FB8FF]" />
              <p className="text-sm font-bold text-white sm:text-base">
                Match has not started yet
              </p>
              <p className="mt-1 text-xs text-[#A9C2D1]">
                Mechi haijaanza au stream haipo hewani
              </p>
            </div>
          )}
        </div>
      )}

      {/* ================= EXACT 1WIN BROADCAST OVERLAY HUD ================= */}
      {/* Top Meta Bar: ID left, live timestamp right */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-3 pt-2 text-[10px] font-mono tracking-wide text-white/75 sm:text-[11px]">
        <span>ID {matchRefCode}</span>
        <span>{hudTime}</span>
      </div>

      {/* Main Broadcast Scoreboard Pill + Attack Ticker */}
      <div className="pointer-events-none absolute top-6 left-2.5 right-2.5 flex items-start justify-between gap-2 sm:top-7 sm:left-3.5 sm:right-3.5">
        <div className="max-w-[82%] space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#0E1622]/92 px-2.5 py-1.5 shadow-lg ring-1 ring-white/10 backdrop-blur-sm sm:gap-2.5 sm:px-3.5 sm:py-2">
            {/* Home Crest + Name */}
            <div className="flex items-center gap-1.5">
              <TeamBadge team={match.homeTeam} size="sm" />
              <span className="hidden text-[11.5px] font-black tracking-tight text-white sm:inline sm:text-[13px]">
                {shortLabel(match.homeTeam.name)}
              </span>
            </div>

            {/* Score Box */}
            <div className="rounded-md bg-white/[0.12] px-2 py-0.5 text-[13px] font-black tracking-wider text-white tabular-nums ring-1 ring-white/25 sm:px-2.5 sm:text-[16px]">
              {match.homeScore}-{match.awayScore}
            </div>

            {/* Away Name + Crest */}
            <div className="flex items-center gap-1.5">
              <span className="hidden text-[11.5px] font-black tracking-tight text-white sm:inline sm:text-[13px]">
                {shortLabel(match.awayTeam.name)}
              </span>
              <TeamBadge team={match.awayTeam} size="sm" />
            </div>

            {/* Minute Badge */}
            <div className="ml-0.5 rounded-md bg-white/[0.14] px-1.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums ring-1 ring-white/20 sm:ml-1 sm:px-2 sm:text-[14px]">
              {minuteBadge}
            </div>
          </div>

          {/* Gold-accented Live Action Ticker */}
          <div className="inline-flex items-center gap-1.5 rounded-md bg-[#0B121D]/90 px-2.5 py-1 shadow-md ring-1 ring-white/10 backdrop-blur-sm">
            <span className="h-3 w-0.5 rounded-full bg-[#FACC15]" />
            <span className={cn("text-[10.5px] font-extrabold tracking-wide uppercase sm:text-[12px]", pitchState.accent)}>
              {pitchState.ticker}
            </span>
          </div>
        </div>

        {/* Top-Right Broadcast Brand Badge */}
        <div className="hidden flex-col items-end rounded-lg bg-[#0E1622]/90 px-3 py-1.5 text-right shadow-lg ring-1 ring-white/10 backdrop-blur-sm sm:flex">
          <span className="flex items-center gap-1 text-[11px] font-black tracking-wider text-white">
            {isLive && <Radio className="live-dot h-3 w-3 text-[#FF3B6B]" />}
            1WIN.LIVE
          </span>
          <span className="text-[9.5px] font-semibold text-[#8FA9B9]">
            {showVideo ? "HD BROADCAST" : "LIVE TRACKER"}
          </span>
        </div>
      </div>

      {/* Bottom Controls: Channel Switcher (CH 1/2/3), Mute, Fullscreen */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pt-6 pb-2.5">
        <div className="flex items-center gap-1.5">
          {streams.length > 0 ? (
            streams.map((feed, idx) => (
              <button
                key={feed.label + idx}
                type="button"
                onClick={() => setActiveChannel(idx)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[10.5px] font-bold transition cursor-pointer",
                  idx === activeChannel
                    ? "bg-[#0075FF] text-white"
                    : "bg-[#0E1622]/85 text-[#CFE0EA] ring-1 ring-white/15 hover:bg-[#1A293B]"
                )}
              >
                {feed.label}
              </button>
            ))
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-[#0E1622]/85 px-2 py-0.5 text-[10px] font-semibold text-[#CFE0EA] ring-1 ring-white/10">
                {pitchState.zone}
              </span>
              {match.stats?.possession && (
                <span className="hidden rounded-md bg-[#0E1622]/80 px-2 py-0.5 text-[10px] font-semibold text-[#A9C2D1] tabular-nums ring-1 ring-white/10 sm:inline">
                  POS {match.stats.possession[0]}%-{match.stats.possession[1]}%
                </span>
              )}
              {match.stats?.shotsOnTarget && (
                <span className="hidden rounded-md bg-[#0E1622]/80 px-2 py-0.5 text-[10px] font-semibold text-[#A9C2D1] tabular-nums ring-1 ring-white/10 sm:inline">
                  SOT {match.stats.shotsOnTarget[0]}-{match.stats.shotsOnTarget[1]}
                </span>
              )}
              {match.stats?.corners && (
                <span className="hidden rounded-md bg-[#0E1622]/80 px-2 py-0.5 text-[10px] font-semibold text-[#A9C2D1] tabular-nums ring-1 ring-white/10 md:inline">
                  COR {match.stats.corners[0]}-{match.stats.corners[1]}
                </span>
              )}
              {match.events && match.events.length > 0 && (() => {
                const last = match.events[match.events.length - 1];
                const icon =
                  last.eventType === "goal"
                    ? "⚽"
                    : last.eventType === "yellow_card"
                    ? "🟨"
                    : last.eventType === "red_card"
                    ? "🟥"
                    : "•";
                return (
                  <span className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-md bg-[#0E1622]/85 px-2 py-0.5 text-[10px] font-semibold text-white ring-1 ring-white/10">
                    <span>{icon}</span>
                    <span className="text-[#38BDF8] tabular-nums">{last.minute}&apos;</span>
                    <span className="truncate">{last.playerName}</span>
                  </span>
                );
              })()}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showVideo && !youtubeEmbed && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? "Unmute broadcast" : "Mute broadcast"}
              className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0E1622]/85 text-white ring-1 ring-white/15 transition hover:bg-[#1D354A] cursor-pointer"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0E1622]/85 text-white ring-1 ring-white/15 transition hover:bg-[#1D354A] cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Stream offline overlay fallback if an external authorized stream errors */}
      {activeStream && streamError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#06131B]/85 px-4 text-center backdrop-blur-xs">
          <Tv className="mb-2 h-8 w-8 text-[#9AB4C3]" />
          <p className="text-sm font-bold text-white">Stream currently offline</p>
          <p className="mt-1 text-xs text-[#9AB4C3]">
            Mechi haijaanza au stream haipo hewani
          </p>
        </div>
      )}
    </div>
  );
}
