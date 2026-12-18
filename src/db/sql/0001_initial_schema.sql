-- 1WIN TZ Initial PostgreSQL Schema Migration (30 normalized tables)
-- Adheres to Supabase / PostgreSQL best practices:
--   - bigint generated always as identity PKs
--   - text + CHECK constraints
--   - timestamptz everywhere
--   - numeric(18,2) for TZS money, numeric(10,4) for decimal odds
--   - explicit indexes on every foreign key
--   - CHECK (balance >= 0) on wallets, UNIQUE idempotency keys on ledger & settlements

CREATE TABLE IF NOT EXISTS users (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'self_excluded')),
  email_verified_at TIMESTAMPTZ,
  email_verify_token TEXT,
  password_reset_token TEXT,
  password_reset_expires_at TIMESTAMPTZ,
  kyc_status TEXT NOT NULL DEFAULT 'not_started' CHECK (kyc_status IN ('not_started', 'pending', 'verified', 'rejected')),
  age_verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_status_idx ON users (status);

CREATE TABLE IF NOT EXISTS user_profiles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  date_of_birth TEXT,
  country_code TEXT NOT NULL DEFAULT 'TZ',
  currency TEXT NOT NULL DEFAULT 'TZS',
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'sw')),
  timezone TEXT NOT NULL DEFAULT 'Africa/Dar_es_Salaam',
  city TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  module TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
CREATE INDEX IF NOT EXISTS role_permissions_permission_id_idx ON role_permissions (permission_id);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role_id)
);
CREATE INDEX IF NOT EXISTS user_roles_role_id_idx ON user_roles (role_id);

CREATE TABLE IF NOT EXISTS sessions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS countries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  flag_emoji TEXT NOT NULL DEFAULT '🏳️'
);

CREATE TABLE IF NOT EXISTS competitions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sport_slug TEXT NOT NULL DEFAULT 'football',
  priority INTEGER NOT NULL DEFAULT 100,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  external_provider TEXT,
  external_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS competitions_country_id_idx ON competitions (country_id);
CREATE INDEX IF NOT EXISTS competitions_sport_priority_idx ON competitions (sport_slug, priority);

CREATE TABLE IF NOT EXISTS seasons (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  competition_id BIGINT NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  is_current BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS seasons_competition_id_idx ON seasons (competition_id);

CREATE TABLE IF NOT EXISTS teams (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country_id BIGINT NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  code TEXT NOT NULL,
  primary_color TEXT NOT NULL DEFAULT '#00E676',
  logo_url TEXT,
  external_provider TEXT,
  external_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS teams_country_id_idx ON teams (country_id);

CREATE TABLE IF NOT EXISTS matches (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  competition_id BIGINT NOT NULL REFERENCES competitions(id) ON DELETE RESTRICT,
  season_id BIGINT REFERENCES seasons(id) ON DELETE SET NULL,
  home_team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
  away_team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
  kickoff_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'halftime', 'finished', 'postponed', 'cancelled', 'abandoned')),
  clock_minute INTEGER,
  home_score INTEGER NOT NULL DEFAULT 0,
  away_score INTEGER NOT NULL DEFAULT 0,
  ht_home_score INTEGER,
  ht_away_score INTEGER,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo_data BOOLEAN NOT NULL DEFAULT TRUE,
  external_provider TEXT NOT NULL DEFAULT 'sample',
  external_id TEXT,
  stats_json JSONB,
  result_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (home_team_id <> away_team_id)
);
CREATE INDEX IF NOT EXISTS matches_competition_id_idx ON matches (competition_id);
CREATE INDEX IF NOT EXISTS matches_season_id_idx ON matches (season_id);
CREATE INDEX IF NOT EXISTS matches_home_team_id_idx ON matches (home_team_id);
CREATE INDEX IF NOT EXISTS matches_away_team_id_idx ON matches (away_team_id);
CREATE INDEX IF NOT EXISTS matches_status_kickoff_idx ON matches (status, kickoff_at);

CREATE TABLE IF NOT EXISTS match_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id BIGINT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  minute INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  team_side TEXT NOT NULL CHECK (team_side IN ('home', 'away')),
  player_name TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS match_events_match_id_idx ON match_events (match_id);

CREATE TABLE IF NOT EXISTS markets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id BIGINT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  market_key TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'main',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'suspended', 'settled', 'void')),
  display_order INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, market_key)
);
CREATE INDEX IF NOT EXISTS markets_match_id_idx ON markets (match_id);

CREATE TABLE IF NOT EXISTS selections (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  market_id BIGINT NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
  outcome_key TEXT NOT NULL,
  label TEXT NOT NULL,
  line TEXT,
  odds NUMERIC(10, 4) NOT NULL CHECK (odds >= 1.01),
  previous_odds NUMERIC(10, 4),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'suspended', 'won', 'lost', 'void')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (market_id, outcome_key)
);
CREATE INDEX IF NOT EXISTS selections_market_id_idx ON selections (market_id);

CREATE TABLE IF NOT EXISTS odds_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  selection_id BIGINT NOT NULL REFERENCES selections(id) ON DELETE CASCADE,
  old_odds NUMERIC(10, 4) NOT NULL,
  new_odds NUMERIC(10, 4) NOT NULL,
  source TEXT NOT NULL DEFAULT 'system',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS odds_history_selection_id_idx ON odds_history (selection_id, recorded_at);

CREATE TABLE IF NOT EXISTS wallets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_type TEXT NOT NULL DEFAULT 'demo' CHECK (wallet_type IN ('demo')),
  currency TEXT NOT NULL DEFAULT 'TZS',
  balance NUMERIC(18, 2) NOT NULL DEFAULT 500000.00 CHECK (balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, wallet_type, currency)
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  wallet_id BIGINT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('demo_credit_grant', 'demo_deposit', 'bet_stake', 'bet_payout', 'bet_void_refund')),
  amount NUMERIC(18, 2) NOT NULL,
  balance_before NUMERIC(18, 2) NOT NULL,
  balance_after NUMERIC(18, 2) NOT NULL CHECK (balance_after >= 0),
  reference_type TEXT,
  reference_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS wallet_transactions_wallet_created_idx ON wallet_transactions (wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transactions_user_id_idx ON wallet_transactions (user_id);

CREATE TABLE IF NOT EXISTS bets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bet_code TEXT NOT NULL UNIQUE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  wallet_id BIGINT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  bet_type TEXT NOT NULL CHECK (bet_type IN ('single', 'accumulator')),
  stake NUMERIC(18, 2) NOT NULL CHECK (stake > 0),
  total_odds NUMERIC(10, 4) NOT NULL CHECK (total_odds >= 1.00),
  potential_return NUMERIC(18, 2) NOT NULL CHECK (potential_return >= 0),
  payout NUMERIC(18, 2) NOT NULL DEFAULT 0.00 CHECK (payout >= 0),
  currency TEXT NOT NULL DEFAULT 'TZS',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost', 'void', 'cancelled')),
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS bets_user_placed_idx ON bets (user_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS bets_wallet_id_idx ON bets (wallet_id);
CREATE INDEX IF NOT EXISTS bets_status_idx ON bets (status);

CREATE TABLE IF NOT EXISTS bet_selections (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bet_id BIGINT NOT NULL REFERENCES bets(id) ON DELETE CASCADE,
  match_id BIGINT NOT NULL REFERENCES matches(id) ON DELETE RESTRICT,
  market_id BIGINT NOT NULL REFERENCES markets(id) ON DELETE RESTRICT,
  selection_id BIGINT NOT NULL REFERENCES selections(id) ON DELETE RESTRICT,
  match_title TEXT NOT NULL,
  market_name TEXT NOT NULL,
  selection_label TEXT NOT NULL,
  odds_at_placement NUMERIC(10, 4) NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost', 'void')),
  settled_at TIMESTAMPTZ,
  UNIQUE (bet_id, selection_id)
);
CREATE INDEX IF NOT EXISTS bet_selections_bet_id_idx ON bet_selections (bet_id);
CREATE INDEX IF NOT EXISTS bet_selections_match_id_idx ON bet_selections (match_id);
CREATE INDEX IF NOT EXISTS bet_selections_market_id_idx ON bet_selections (market_id);
CREATE INDEX IF NOT EXISTS bet_selections_selection_id_idx ON bet_selections (selection_id);

CREATE TABLE IF NOT EXISTS settlements (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  settlement_key TEXT NOT NULL UNIQUE,
  bet_id BIGINT NOT NULL UNIQUE REFERENCES bets(id) ON DELETE RESTRICT,
  outcome TEXT NOT NULL CHECK (outcome IN ('won', 'lost', 'void')),
  payout_amount NUMERIC(18, 2) NOT NULL DEFAULT 0.00,
  result_source TEXT NOT NULL,
  settled_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS settlements_settled_by_idx ON settlements (settled_by_user_id);

CREATE TABLE IF NOT EXISTS casino_providers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  aggregator_name TEXT,
  integration_status TEXT NOT NULL DEFAULT 'pending_agreement' CHECK (integration_status IN ('authorized_demo', 'sandbox', 'pending_agreement', 'disabled')),
  supports_tanzania BOOLEAN NOT NULL DEFAULT TRUE,
  supports_tzs BOOLEAN NOT NULL DEFAULT TRUE,
  supports_demo_mode BOOLEAN NOT NULL DEFAULT TRUE,
  license_notes TEXT,
  config_meta JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS casino_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon_name TEXT NOT NULL DEFAULT 'sparkles',
  display_order INTEGER NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS casino_games (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider_id BIGINT NOT NULL REFERENCES casino_providers(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  external_game_id TEXT,
  thumbnail_gradient TEXT NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#00E676',
  badge_text TEXT,
  rtp TEXT,
  volatility TEXT,
  is_demo_available BOOLEAN NOT NULL DEFAULT FALSE,
  demo_launch_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_new BOOLEAN NOT NULL DEFAULT FALSE,
  is_live_dealer BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  play_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS casino_games_provider_id_idx ON casino_games (provider_id);
CREATE INDEX IF NOT EXISTS casino_games_featured_idx ON casino_games (is_featured, play_count DESC);

CREATE TABLE IF NOT EXISTS casino_game_categories (
  game_id BIGINT NOT NULL REFERENCES casino_games(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES casino_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, category_id)
);
CREATE INDEX IF NOT EXISTS casino_game_categories_category_id_idx ON casino_game_categories (category_id);

CREATE TABLE IF NOT EXISTS user_favorite_games (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id BIGINT NOT NULL REFERENCES casino_games(id) ON DELETE CASCADE,
  last_played_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, game_id)
);
CREATE INDEX IF NOT EXISTS user_favorite_games_game_id_idx ON user_favorite_games (game_id);

CREATE TABLE IF NOT EXISTS promotions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  description TEXT NOT NULL,
  promo_type TEXT NOT NULL CHECK (promo_type IN ('welcome', 'sports', 'casino', 'free_bet', 'tournament', 'special_event')),
  badge_label TEXT NOT NULL DEFAULT 'DEMO PREVIEW',
  accent_gradient TEXT NOT NULL DEFAULT 'from-emerald-600 to-teal-900',
  cta_label TEXT NOT NULL DEFAULT 'View Details',
  cta_href TEXT NOT NULL DEFAULT '/football',
  terms_summary TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo_only BOOLEAN NOT NULL DEFAULT TRUE,
  requires_regulatory_review BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS promotions_active_type_idx ON promotions (is_active, promo_type);
CREATE INDEX IF NOT EXISTS promotions_created_by_idx ON promotions (created_by_user_id);

CREATE TABLE IF NOT EXISTS responsible_gambling_limits (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  daily_stake_limit NUMERIC(18, 2),
  weekly_stake_limit NUMERIC(18, 2),
  daily_loss_limit NUMERIC(18, 2),
  session_time_limit_minutes INTEGER,
  self_excluded_until TIMESTAMPTZ,
  reality_check_minutes INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_logs_user_id_idx ON audit_logs (user_id);
CREATE INDEX IF NOT EXISTS audit_logs_action_created_idx ON audit_logs (action, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  summary TEXT NOT NULL,
  before_state JSONB,
  after_state JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_activity_logs_admin_id_idx ON admin_activity_logs (admin_user_id);
CREATE INDEX IF NOT EXISTS admin_activity_logs_created_idx ON admin_activity_logs (created_at DESC);
