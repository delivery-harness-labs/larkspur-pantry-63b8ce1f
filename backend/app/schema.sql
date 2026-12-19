-- The product's own database. Created by the backend when it starts; safe to run again.
CREATE TABLE IF NOT EXISTS product (id TEXT PRIMARY KEY, client TEXT, summary TEXT, mold_version INT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, text TEXT NOT NULL, source TEXT, position INT NOT NULL);
CREATE TABLE IF NOT EXISTS params (name TEXT PRIMARY KEY, value JSONB, position INT NOT NULL);
CREATE TABLE IF NOT EXISTS decisions (id TEXT PRIMARY KEY, decision TEXT, reason TEXT, position INT NOT NULL);
CREATE TABLE IF NOT EXISTS kinds (kind TEXT PRIMARY KEY, work TEXT, position INT NOT NULL);
CREATE TABLE IF NOT EXISTS releases (version TEXT PRIMARY KEY, mold_version INT, checks_passed INT, checks_total INT,
    bugs_caught INT, bugs_planted INT, commit_sha TEXT, run_id TEXT, known_gaps JSONB, position INT NOT NULL);
-- Every piece of work the software handled. Written by the harness as the work is done.
CREATE TABLE IF NOT EXISTS activity (
    id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT now(), request_id TEXT UNIQUE, kind TEXT, subject TEXT,
    status TEXT, summary TEXT, version TEXT, virtual_now TEXT, seconds DOUBLE PRECISION);
