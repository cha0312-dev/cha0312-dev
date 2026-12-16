-- Daily counter table for the VISITORS card in the profile README.
-- One row per local calendar day; the Worker upserts (+1) on every /views.svg request.
CREATE TABLE IF NOT EXISTS visits (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);
