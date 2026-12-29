CREATE TABLE IF NOT EXISTS support_chat_messages (
  id SERIAL PRIMARY KEY,
  session_key VARCHAR(96) NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  visitor_name VARCHAR(120),
  sender_role VARCHAR(16) NOT NULL CHECK (sender_role IN ('user', 'agent', 'system')),
  agent_name VARCHAR(80),
  body TEXT NOT NULL,
  quoted_text TEXT,
  attachment_name VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_chat_session_created
  ON support_chat_messages (session_key, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_support_chat_user_created
  ON support_chat_messages (user_id, created_at ASC);
