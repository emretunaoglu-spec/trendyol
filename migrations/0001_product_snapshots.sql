CREATE TABLE IF NOT EXISTS product_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  favorite_raw TEXT,
  favorite_num INTEGER,
  review_count INTEGER,
  price_num REAL,
  is_sold_out INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_snapshots_product_time
  ON product_snapshots (product_id, captured_at DESC);
