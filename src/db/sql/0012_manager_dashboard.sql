-- 1WIN MANAGER DASHBOARD — Non-destructive extension to existing affiliate & betting tables

-- 1. Extend affiliates with Partner Application Workflow + Master/Sub-Partner Hierarchy
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS parent_affiliate_id BIGINT REFERENCES affiliates(id) ON DELETE SET NULL;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS partner_tier TEXT NOT NULL DEFAULT 'master';
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS application_id TEXT;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS contact_name TEXT;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS platform_info TEXT;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS review_notes TEXT;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS reviewed_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS affiliates_application_id_uidx ON affiliates (application_id) WHERE application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS affiliates_parent_idx ON affiliates (parent_affiliate_id);
CREATE INDEX IF NOT EXISTS affiliates_status_idx ON affiliates (status);
CREATE INDEX IF NOT EXISTS affiliates_tier_idx ON affiliates (partner_tier);

-- Backfill application_id & activated_at cleanly for existing active records
UPDATE affiliates
SET application_id = 'APP-' || LPAD(id::TEXT, 5, '0')
WHERE application_id IS NULL;

UPDATE affiliates
SET activated_at = created_at
WHERE status = 'active' AND activated_at IS NULL;

-- 2. Extend affiliate_links with campaign status & disable controls
ALTER TABLE affiliate_links ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE affiliate_links ADD COLUMN IF NOT EXISTS disabled_reason TEXT;
ALTER TABLE affiliate_links ADD COLUMN IF NOT EXISTS campaign_code TEXT;

UPDATE affiliate_links
SET campaign_code = 'CMP-' || LPAD(id::TEXT, 4, '0')
WHERE campaign_code IS NULL;

-- 3. Private Manager Notes on Partner Profiles (never exposed to ordinary partners)
CREATE TABLE IF NOT EXISTS manager_notes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  affiliate_id BIGINT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  author_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category TEXT NOT NULL DEFAULT 'general',
  note_text TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS manager_notes_affiliate_idx ON manager_notes (affiliate_id, created_at DESC);

-- 4. Manager Notifications Center
CREATE TABLE IF NOT EXISTS manager_notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  notification_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS manager_notifications_read_idx ON manager_notifications (is_read, created_at DESC);

-- 5. Manager Settings & Alert Thresholds
CREATE TABLE IF NOT EXISTS manager_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO manager_settings (key, value_json)
VALUES
  ('alert_thresholds', '{"inactivityDays": 14, "declinePercent": 25, "growthPercent": 40, "lowActivityPlayers": 2, "attributionPolicy": "first_click_30d"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 6. Audited Hierarchy Reassignment History
CREATE TABLE IF NOT EXISTS affiliate_hierarchy_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  affiliate_id BIGINT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  previous_parent_id BIGINT REFERENCES affiliates(id) ON DELETE SET NULL,
  new_parent_id BIGINT REFERENCES affiliates(id) ON DELETE SET NULL,
  changed_by_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS affiliate_hierarchy_audit_aff_idx ON affiliate_hierarchy_audit (affiliate_id, created_at DESC);

-- 7. Signed Platform Integration Events (idempotent ingestion)
CREATE TABLE IF NOT EXISTS integration_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'betting_platform',
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS integration_events_event_id_uidx ON integration_events (event_id);
CREATE INDEX IF NOT EXISTS integration_events_type_status_idx ON integration_events (event_type, status, created_at DESC);

-- 8. Manager RBAC Roles & Permissions (idempotent)
INSERT INTO roles (code, name, description)
VALUES
  ('manager', 'Affiliate Manager', 'Manage partners, validate applications, monitor statistics and investigate referred players.'),
  ('finance_manager', 'Finance Manager', 'Access authorised financial statistics, revenue reports and payout processing.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, name, module)
VALUES
  ('manager.overview.read', 'View Manager Overview', 'manager'),
  ('manager.partners.read', 'View Partners', 'manager'),
  ('manager.partners.manage', 'Manage Partners', 'manager'),
  ('manager.applications.read', 'View Partner Applications', 'manager'),
  ('manager.applications.review', 'Approve/Reject Applications', 'manager'),
  ('manager.hierarchy.manage', 'Manage Partner Hierarchy', 'manager'),
  ('manager.players.investigate', 'Investigate Player IDs', 'manager'),
  ('manager.analytics.read', 'View Performance Analytics', 'manager'),
  ('manager.campaigns.read', 'View Campaigns & Links', 'manager'),
  ('manager.campaigns.manage', 'Enable/Disable Links', 'manager'),
  ('manager.finance.read', 'View Financial Statistics', 'manager'),
  ('manager.finance.manage', 'Manage Payouts & Finance', 'manager'),
  ('manager.reports.export', 'Export Reports', 'manager'),
  ('manager.notifications.manage', 'Manage Notifications', 'manager'),
  ('manager.settings.manage', 'Manage Alert Thresholds', 'manager'),
  ('manager.audit.read', 'View Audit Logs', 'manager'),
  ('manager.rbac.manage', 'Manage Manager Accounts & Permissions', 'manager')
ON CONFLICT (code) DO NOTHING;

-- Map Super Admin to all manager permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'super_admin' AND p.module = 'manager'
ON CONFLICT DO NOTHING;

-- Map Manager role to operational permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'manager.overview.read',
  'manager.partners.read',
  'manager.partners.manage',
  'manager.applications.read',
  'manager.applications.review',
  'manager.hierarchy.manage',
  'manager.players.investigate',
  'manager.analytics.read',
  'manager.campaigns.read',
  'manager.campaigns.manage',
  'manager.reports.export',
  'manager.notifications.manage',
  'manager.audit.read'
)
WHERE r.code = 'manager'
ON CONFLICT DO NOTHING;

-- Map Finance Manager role to financial permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'manager.overview.read',
  'manager.finance.read',
  'manager.finance.manage',
  'manager.reports.export',
  'manager.audit.read',
  'manager.notifications.manage'
)
WHERE r.code = 'finance_manager'
ON CONFLICT DO NOTHING;
