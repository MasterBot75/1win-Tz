-- Authorize existing owner account for 1win Manager Dashboard (no credentials stored)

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

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
CROSS JOIN roles r
WHERE lower(u.email) = 'info.masterpes@gmail.com'
  AND r.code = 'super_admin'
ON CONFLICT (user_id, role_id) DO NOTHING;
