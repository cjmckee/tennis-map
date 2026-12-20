-- Ratings and comments for NYC Tennis Map. Run once:
--   npx wrangler d1 execute tennis-map-reviews --remote --file schema.sql
-- Safe to run again (IF NOT EXISTS).

-- One row per device per venue. `owner` is sha256(deviceId + ':' + venueId),
-- so the raw device id is never stored and one device can't be linked across venues.
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  venue_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  overall INTEGER NOT NULL CHECK (overall BETWEEN 1 AND 5),
  aspect_courts INTEGER CHECK (aspect_courts BETWEEN 1 AND 5),
  aspect_booking INTEGER CHECK (aspect_booking BETWEEN 1 AND 5),
  aspect_value INTEGER CHECK (aspect_value BETWEEN 1 AND 5),
  comment TEXT,
  name TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  UNIQUE (venue_id, owner)
);
CREATE INDEX IF NOT EXISTS reviews_by_venue ON reviews (venue_id, created_at);

-- `reporter` is the day's IP hash, so one person counts once per day.
CREATE TABLE IF NOT EXISTS reports (
  review_id TEXT NOT NULL,
  reporter TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (review_id, reporter)
);

-- Write counts per IP hash per hour, for rate limiting. Old hours are deleted as we go.
CREATE TABLE IF NOT EXISTS hits (
  key TEXT NOT NULL,
  hour TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (key, hour)
);
