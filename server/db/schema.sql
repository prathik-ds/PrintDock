-- Printers managed by the server
CREATE TABLE IF NOT EXISTS printers (
  system_name TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  driver_name TEXT DEFAULT '',
  port_name TEXT DEFAULT '',
  connection_type TEXT DEFAULT 'USB',
  status TEXT DEFAULT 'Ready',
  ink_level INTEGER DEFAULT NULL,
  paper_status TEXT DEFAULT 'OK',
  trays_json TEXT DEFAULT '["Auto Select","Tray 1","Tray 2"]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Uploaded files metadata
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  converted_pdf_path TEXT DEFAULT NULL,
  thumbnail_path TEXT DEFAULT NULL,
  mime_type TEXT NOT NULL,
  extension TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1,
  client_ip TEXT DEFAULT '',
  device_name TEXT DEFAULT '',
  scan_status TEXT DEFAULT 'clean',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Active & completed print queue jobs
CREATE TABLE IF NOT EXISTS print_jobs (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  printer_name TEXT NOT NULL,
  printer_display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending', -- Pending, Converting, Printing, Paused, Completed, Cancelled, Failed
  progress INTEGER NOT NULL DEFAULT 0,
  error_message TEXT DEFAULT NULL,
  options_json TEXT NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1,
  total_pages_printed INTEGER NOT NULL DEFAULT 1,
  copies INTEGER NOT NULL DEFAULT 1,
  color_mode TEXT NOT NULL DEFAULT 'bw',
  estimated_cost REAL NOT NULL DEFAULT 0,
  client_ip TEXT DEFAULT '',
  device_name TEXT DEFAULT '',
  print_code_used TEXT DEFAULT NULL,
  started_at TEXT DEFAULT NULL,
  completed_at TEXT DEFAULT NULL,
  duration_ms INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE
);

-- Persistent print history (survives file cleanup)
CREATE TABLE IF NOT EXISTS print_history (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  printer_name TEXT NOT NULL,
  printer_display_name TEXT NOT NULL,
  pages INTEGER NOT NULL DEFAULT 1,
  copies INTEGER NOT NULL DEFAULT 1,
  total_pages INTEGER NOT NULL DEFAULT 1,
  color_mode TEXT NOT NULL DEFAULT 'bw',
  paper_size TEXT NOT NULL DEFAULT 'A4',
  duplex TEXT NOT NULL DEFAULT 'single',
  cost REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '$',
  client_ip TEXT DEFAULT '',
  device_name TEXT DEFAULT '',
  status TEXT NOT NULL,
  duration_ms INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Favorite print settings / templates
CREATE TABLE IF NOT EXISTS print_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  options_json TEXT NOT NULL,
  is_template INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One-time print codes for cyber cafe / paid printing
CREATE TABLE IF NOT EXISTS print_codes (
  code TEXT PRIMARY KEY,
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses_count INTEGER NOT NULL DEFAULT 0,
  max_pages INTEGER DEFAULT NULL,
  note TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Dynamic runtime settings (overrides default.json)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON print_jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_created ON print_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_created ON print_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_files_created ON files(created_at DESC);

