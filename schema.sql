-- View counts for /s/<key> (D1). Create once: npx wrangler d1 execute family-tree-views --remote --file schema.sql
CREATE TABLE IF NOT EXISTS views (key TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (key, day));
