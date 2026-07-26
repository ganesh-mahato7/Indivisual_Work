require('dotenv').config()
const { Pool } = require('pg')

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
})

const migrate = async () => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // ── Extensions ─────────────────────────────────────
    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`)
    await client.query(`CREATE EXTENSION IF NOT EXISTS "pg_trgm"`)

    // ── USERS ───────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id                    UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
        username              VARCHAR(50)   NOT NULL UNIQUE,
        email                 VARCHAR(255)  NOT NULL UNIQUE,
        password_hash         TEXT          NOT NULL,
        avatar_url            TEXT,
        bio                   VARCHAR(160)  DEFAULT '',
        is_online             BOOLEAN       NOT NULL DEFAULT FALSE,
        last_seen             TIMESTAMPTZ   DEFAULT NOW(),
        is_admin              BOOLEAN       NOT NULL DEFAULT FALSE,
        is_banned             BOOLEAN       NOT NULL DEFAULT FALSE,
        is_verified           BOOLEAN       NOT NULL DEFAULT FALSE,
        verify_token          TEXT,
        verify_token_expires  TIMESTAMPTZ,
        reset_token           TEXT,
        reset_token_expires   TIMESTAMPTZ,
        created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW()
      )
    `)

    // ── REFRESH TOKENS ──────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash  TEXT        NOT NULL UNIQUE,
        expires_at  TIMESTAMPTZ NOT NULL,
        revoked     BOOLEAN     NOT NULL DEFAULT FALSE,
        revoked_at  TIMESTAMPTZ,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)

    // ── CONVERSATIONS ───────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        is_group    BOOLEAN     NOT NULL DEFAULT FALSE,
        name        VARCHAR(100),
        avatar_url  TEXT,
        created_by  UUID        REFERENCES users(id) ON DELETE SET NULL,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)

    // ── CONVERSATION MEMBERS ────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS conversation_members (
        id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        user_id         UUID        NOT NULL REFERENCES users(id)         ON DELETE CASCADE,
        role            VARCHAR(10) NOT NULL DEFAULT 'member'
                          CHECK (role IN ('member', 'admin')),
        last_read_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (conversation_id, user_id)
      )
    `)

    // ── MESSAGES ────────────────────────────────────────
    // media_name stores the original uploaded filename (e.g. "Assignment5.pdf").
    // Cloudinary generates its own public_id so the URL alone can't recover
    // the original name — we store it here so the receiver sees the real filename.
    await client.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        sender_id       UUID        NOT NULL REFERENCES users(id)         ON DELETE CASCADE,
        content         TEXT,
        media_url       TEXT,
        media_type      VARCHAR(10) NOT NULL DEFAULT 'none'
                          CHECK (media_type IN ('none', 'image', 'document')),
        media_name      VARCHAR(255),
        is_deleted      BOOLEAN     NOT NULL DEFAULT FALSE,
        deleted_for     UUID[]      NOT NULL DEFAULT ARRAY[]::UUID[],
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)

    // ── MESSAGE RECEIPTS ────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS message_receipts (
        id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        message_id  UUID        NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
        user_id     UUID        NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
        status      VARCHAR(10) NOT NULL DEFAULT 'delivered'
                      CHECK (status IN ('delivered', 'seen')),
        seen_at     TIMESTAMPTZ,
        UNIQUE (message_id, user_id)
      )
    `)

    // ── FRIENDSHIPS ─────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS friendships (
        id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        requester_id UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        addressee_id UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status       VARCHAR(10) NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'accepted', 'blocked')),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (requester_id, addressee_id)
      )
    `)

    // ── INDEXES ─────────────────────────────────────────
    await client.query(`CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_messages_sender       ON messages(sender_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_messages_created      ON messages(created_at DESC)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_members_user          ON conversation_members(user_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_members_conversation  ON conversation_members(conversation_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_receipts_message      ON message_receipts(message_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_receipts_user         ON message_receipts(user_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships(requester_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships(addressee_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user   ON refresh_tokens(user_id)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash   ON refresh_tokens(token_hash)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_users_email           ON users(email)`)
    await client.query(`CREATE INDEX IF NOT EXISTS idx_users_username        ON users(username)`)

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_messages_fts
      ON messages USING GIN (to_tsvector('english', coalesce(content, '')))
    `)

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_users_username_trgm
      ON users USING GIN (username gin_trgm_ops)
    `)

    // ── AUTO-UPDATE updated_at TRIGGER ──────────────────
    await client.query(`
      CREATE OR REPLACE FUNCTION update_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `)

    for (const table of ['users', 'conversations', 'messages', 'friendships']) {
      await client.query(`DROP TRIGGER IF EXISTS trg_${table}_updated_at ON ${table}`)
      await client.query(`
        CREATE TRIGGER trg_${table}_updated_at
        BEFORE UPDATE ON ${table}
        FOR EACH ROW EXECUTE FUNCTION update_updated_at()
      `)
    }

    await client.query('COMMIT')
    console.log('✅  All tables, indexes and triggers created successfully')
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('❌  Migration failed:', err.message)
    process.exit(1)
  } finally {
    client.release()
    pool.end()
  }
}

migrate()