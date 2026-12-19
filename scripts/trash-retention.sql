-- Run once before deploying to a database that predates Trash.
BEGIN;
ALTER TABLE files ADD COLUMN IF NOT EXISTS trashed_at timestamp;
-- Unknown deletion dates get a full recovery window from migration time.
UPDATE files SET trashed_at = statement_timestamp() AT TIME ZONE 'UTC'
WHERE is_trash AND trashed_at IS NULL;
CREATE INDEX IF NOT EXISTS files_trash_expiry_idx ON files (trashed_at) WHERE is_trash;
COMMIT;
