export type MatchStatus =
  | "scheduled"
  | "live"
  | "halftime"
  | "finished"
  | "postponed"
  | "cancelled"
  | "abandoned";

export type MarketStatus = "open" | "suspended" | "settled" | "void";

export type SelectionStatus = "open" | "suspended" | "won" | "lost" | "void";

export interface TeamDTO {
  id: number;
  name: string;
  shortName: string;
  code: string;
  primaryColor: string;
  logoUrl?: string | null;
}

export interface CompetitionDTO {
  id: number;
  slug: string;
  name: string;
  countryName: string;
  countryCode: string;
  sportSlug: string;
  priority: number;
  isPopular: boolean;
  logoUrl?: string | null;
  flagUrl?: string | null;
  matchCount?: number;
}

export interface SelectionDTO {
  id: number;
  marketId: number;
  outcomeKey: string;
  label: string;
  line?: string | null;
  odds: number;
  previousOdds?: number | null;
  status: SelectionStatus;
}

export interface MarketDTO {
  id: number;
  matchId: number;
  marketKey: string;
  name: string;
  category: string;
  status: MarketStatus;
  displayOrder: number;
  selections: SelectionDTO[];
}

export interface MatchStatsDTO {
  possession?: [number, number];
  shots?: [number, number];
  shotsOnTarget?: [number, number];
  corners?: [number, number];
  yellowCards?: [number, number];
  redCards?: [number, number];
  attacks?: [number, number];
  dangerousAttacks?: [number, number];
}

export interface MatchEventDTO {
  id: number;
  minute: number;
  eventType: "goal" | "yellow_card" | "red_card" | "substitution" | "var" | "penalty";
  teamSide: "home" | "away";
  playerName: string;
  detail?: string | null;
}

export interface MatchDTO {
  id: number;
  competition: CompetitionDTO;
  homeTeam: TeamDTO;
  awayTeam: TeamDTO;
  kickoffAt: string;
  status: MatchStatus;
  clockMinute: number | null;
  homeScore: number;
  awayScore: number;
  htHomeScore: number | null;
  htAwayScore: number | null;
  isFeatured: boolean;
  isDemoData: boolean;
  providerName: string;
  marketCount: number;
  stats?: MatchStatsDTO | null;
  events?: MatchEventDTO[];
  markets: MarketDTO[];
}

export interface BetSlipItem {
  selectionId: number;
  marketId: number;
  matchId: number;
  matchTitle: string;
  competitionName: string;
  marketName: string;
  selectionLabel: string;
  odds: number;
  initialOdds: number;
  isLive: boolean;
  status: SelectionStatus;
  kickoffAt?: string;
  sportName?: string;
  countryName?: string;
  homeTeamName?: string;
  awayTeamName?: string;
}

export interface AuthUserDTO {
  id: number;
  username: string;
  email: string;
  status: string;
  emailVerified: boolean;
  kycStatus: string;
  roles: string[];
  permissions: string[];
  profile: {
    fullName: string | null;
    phone: string | null;
    countryCode: string;
    currency: string;
    locale: "en" | "sw";
    timezone: string;
  };
  wallet: {
    id: number;
    currency: string;
    balance: number;
    walletType: "demo" | "real";
  };
  wallets?: Array<{
    currency: "TZS" | "KES" | "UGX";
    balance: number;
  }>;
  isDemoAccount?: boolean;
  isPartnerDemo?: boolean;
}

export interface CasinoGameDTO {
  id: number;
  slug: string;
  title: string;
  providerCode: string;
  providerName: string;
  providerStatus: "authorized_demo" | "sandbox" | "pending_agreement" | "disabled";
  categories: string[];
  thumbnailGradient: string;
  accentColor: string;
  badgeText?: string | null;
  rtp: string | null;
  volatility: string | null;
  isDemoAvailable: boolean;
  isFeatured: boolean;
  isNew: boolean;
  isLiveDealer: boolean;
  playCount: number;
  demoLaunchUrl?: string | null;
}

export interface PromotionDTO {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  promoType: string;
  badgeLabel: string;
  accentGradient: string;
  ctaLabel: string;
  ctaHref: string;
  termsSummary: string;
  isActive: boolean;
  isDemoOnly: boolean;
  requiresRegulatoryReview: boolean;
  startsAt: string | null;
  endsAt: string | null;
}
