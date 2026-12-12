CREATE TABLE reports (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('many', 'few', 'full', 'class', 'closed')),
  updated_at INTEGER NOT NULL,
  UNIQUE (room_id, token_hash)
);
CREATE INDEX reports_by_time ON reports(updated_at);

CREATE TABLE reviews (
  room_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  quiet INTEGER NOT NULL CHECK (quiet BETWEEN 1 AND 5),
  power INTEGER NOT NULL CHECK (power BETWEEN 1 AND 5),
  comfort INTEGER NOT NULL CHECK (comfort BETWEEN 1 AND 5),
  PRIMARY KEY (room_id, token_hash)
) WITHOUT ROWID;
