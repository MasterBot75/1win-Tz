-- 0019_betwave_predictions.sql
-- Betwave Prediction Feed tables for community predictions, likes, and subscriptions.

CREATE TABLE IF NOT EXISTS betwave_predictions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_type TEXT NOT NULL DEFAULT 'community' CHECK (author_type IN ('pro', 'community', 'ai', 'celebrity')),
  title TEXT,
  sport_slug TEXT NOT NULL DEFAULT 'soccer',
  total_odds NUMERIC(12, 4) NOT NULL CHECK (total_odds > 1),
  legs_json JSONB NOT NULL,
  likes_count INT NOT NULL DEFAULT 0,
  placed_bets_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS betwave_predictions_created_idx ON betwave_predictions (created_at DESC);
CREATE INDEX IF NOT EXISTS betwave_predictions_author_idx ON betwave_predictions (author_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS betwave_likes (
  prediction_id BIGINT NOT NULL REFERENCES betwave_predictions(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (prediction_id, user_id)
);

CREATE TABLE IF NOT EXISTS betwave_subscriptions (
  author_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscriber_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (author_user_id, subscriber_user_id)
);
