-- Turso schema (applied by hand; the app does not migrate).
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  notes TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,                     -- YYYY-MM-DD, first occurrence
  time TEXT,                              -- HH:MM, NULL = all day
  end_time TEXT,
  freq TEXT NOT NULL DEFAULT 'none' CHECK (freq IN ('none','daily','weekly','monthly','yearly')),
  every INTEGER NOT NULL DEFAULT 1 CHECK (every >= 1),
  days TEXT NOT NULL DEFAULT '',          -- weekly: '1,3' (0 = Sun); '' = start date's weekday
  until TEXT,                             -- YYYY-MM-DD inclusive, NULL = forever
  who TEXT NOT NULL DEFAULT '',           -- last editor
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  category TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 1 CHECK (priority IN (0, 1, 2)),  -- low, normal, high
  assignee TEXT NOT NULL DEFAULT 'All'    -- 'All' or a name from PEOPLE in app.js
);

-- One row per ticked-off occurrence
CREATE TABLE IF NOT EXISTS done (
  entry_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  who TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (entry_id, day)
);
