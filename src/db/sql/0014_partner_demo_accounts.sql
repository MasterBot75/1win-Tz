-- Partner Demo Accounts: manager-generated logins with rechargeable balances and blocked deposits/withdrawals

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_partner_demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_partner_affiliate_id BIGINT REFERENCES affiliates(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_created_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_label TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_recharged_total NUMERIC(18, 2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS users_partner_demo_idx ON users (is_partner_demo, demo_partner_affiliate_id);

-- RBAC permission for creating and recharging partner demo accounts
INSERT INTO permissions (code, name, module)
VALUES ('manager.demo_accounts.manage', 'Generate & Recharge Partner Demo Accounts', 'manager')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'manager.demo_accounts.manage'
WHERE r.code IN ('super_admin', 'manager')
ON CONFLICT DO NOTHING;
