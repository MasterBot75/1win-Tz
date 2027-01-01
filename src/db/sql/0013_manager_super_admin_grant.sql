-- Authorize pro.theleveler@gmail.com as the ONLY 1win Manager Dashboard Super Admin (no credentials stored)

INSERT INTO roles (code, name, description)
VALUES (
  'super_admin',
  'Super Admin',
  'Full control of the management platform.'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'super_admin' AND p.module = 'manager'
ON CONFLICT DO NOTHING;

-- Remove manager-level roles from every account except pro.theleveler@gmail.com
DELETE FROM user_roles ur
USING roles r, users u
WHERE ur.role_id = r.id
  AND ur.user_id = u.id
  AND r.code IN ('super_admin', 'administrator', 'manager', 'finance_manager')
  AND lower(u.email) <> 'pro.theleveler@gmail.com';

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
CROSS JOIN roles r
WHERE lower(u.email) = 'pro.theleveler@gmail.com'
  AND r.code = 'super_admin'
ON CONFLICT (user_id, role_id) DO NOTHING;
