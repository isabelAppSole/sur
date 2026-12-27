CREATE TABLE IF NOT EXISTS economy (
    user_id VARCHAR(30) PRIMARY KEY,
    balance INTEGER NOT NULL DEFAULT 0,
    last_daily TIMESTAMP,
    last_work TIMESTAMP,
    bio TEXT,
    premium_until TIMESTAMP
);

ALTER TABLE economy ADD COLUMN IF NOT EXISTS bio TEXT;

ALTER TABLE economy ADD COLUMN IF NOT EXISTS premium_until TIMESTAMP;

ALTER TABLE economy ADD COLUMN IF NOT EXISTS last_work TIMESTAMP;

ALTER TABLE economy ADD COLUMN IF NOT EXISTS solecoins_diamante INTEGER DEFAULT 0;

ALTER TABLE economy ADD COLUMN IF NOT EXISTS solecoins_ultra INTEGER DEFAULT 0;

ALTER TABLE economy ADD COLUMN IF NOT EXISTS last_horoscopo DATE;

INSERT INTO economy (user_id, balance, solecoins_diamante, solecoins_ultra)
VALUES ('738425516155076629', 2147483647, 2147483647, 2147483647)
ON CONFLICT (user_id) DO UPDATE SET
    balance = 2147483647,
    solecoins_diamante = 2147483647,
    solecoins_ultra = 2147483647;

CREATE TABLE IF NOT EXISTS server_ads (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(30) NOT NULL,
    server_name VARCHAR(100),
    description TEXT,
    invite_url TEXT NOT NULL,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS guild_settings (
    guild_id VARCHAR(30) PRIMARY KEY,
    language VARCHAR(10) NOT NULL DEFAULT 'es',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS antiraid_config (
    guild_id        VARCHAR(255) PRIMARY KEY,
    enabled         BOOLEAN DEFAULT false,
    threshold       INTEGER DEFAULT 5,
    timewindow      INTEGER DEFAULT 10,
    action          VARCHAR(50) DEFAULT 'kick',
    log_channel_id  VARCHAR(255) DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS automod_settings (
    guild_id       VARCHAR(255) PRIMARY KEY,
    enabled        BOOLEAN DEFAULT true,
    log_channel_id VARCHAR(255) DEFAULT NULL,
    discord_rule_id TEXT DEFAULT NULL
);

ALTER TABLE automod_settings ADD COLUMN IF NOT EXISTS log_channel_id VARCHAR(255) DEFAULT NULL;

ALTER TABLE automod_settings ADD COLUMN IF NOT EXISTS discord_rule_id TEXT DEFAULT NULL;

CREATE TABLE IF NOT EXISTS automod_infractions (
    guild_id         VARCHAR(255),
    user_id          VARCHAR(255),
    count            INTEGER DEFAULT 0,
    last_infraction  TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS automod_rules (
    guild_id    VARCHAR(255),
    infractions INTEGER,
    action      VARCHAR(50),
    duration    INTEGER DEFAULT 0,
    PRIMARY KEY (guild_id, infractions)
);

CREATE TABLE IF NOT EXISTS traduccion_config (
    guild_id    VARCHAR(255),
    channel_id  VARCHAR(255),
    target_lang VARCHAR(10) DEFAULT 'es',
    enabled     BOOLEAN DEFAULT true,
    PRIMARY KEY (guild_id, channel_id)
);

CREATE TABLE IF NOT EXISTS trivia_stats (
    user_id VARCHAR(30) NOT NULL,
    guild_id VARCHAR(30) NOT NULL,
    points INTEGER DEFAULT 0,
    correct INTEGER DEFAULT 0,
    total INTEGER DEFAULT 0,
    games_played INTEGER DEFAULT 0,
    PRIMARY KEY (user_id, guild_id)
);

CREATE TABLE IF NOT EXISTS md_blacklist (
 guild_id text PRIMARY KEY, actor_id text NOT NULL, attempted_total bigint NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS md_link_usage (
 guild_id text NOT NULL, amount integer NOT NULL CHECK(amount>0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS md_link_usage_guild_time ON md_link_usage(guild_id,created_at);

CREATE TABLE IF NOT EXISTS guardian_user_blacklist (
 user_id text PRIMARY KEY, guild_id text NOT NULL, reason text NOT NULL,
 evidence text NOT NULL DEFAULT '', actor_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
