PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin')),
  is_active INTEGER NOT NULL DEFAULT 1,
  notification_prefs_json TEXT NOT NULL DEFAULT '{"in_app":true,"email":false,"min_match_score":55}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS safe_hubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  hub_type TEXT NOT NULL CHECK (hub_type IN ('SECURITY_DESK', 'TRANSIT_OFFICE', 'CAMPUS_CENTER', 'PUBLIC_SAFE_ZONE')),
  address TEXT NOT NULL,
  zone TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  hours TEXT NOT NULL DEFAULT '08:00 - 20:00',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS lost_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  color TEXT,
  brand TEXT,
  image_path TEXT,
  lost_location TEXT NOT NULL,
  possible_locations_json TEXT NOT NULL DEFAULT '[]',
  lost_date TEXT NOT NULL,
  lost_time TEXT,
  distinctive_features TEXT,
  incident_lat REAL,
  incident_lng REAL,
  is_suspicious INTEGER NOT NULL DEFAULT 0,
  moderation_note TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'MATCHED', 'RECOVERED', 'CLOSED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lost_items_user ON lost_items(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lost_items_status ON lost_items(status);
CREATE INDEX IF NOT EXISTS idx_lost_items_category ON lost_items(category);

CREATE TABLE IF NOT EXISTS found_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  color TEXT,
  brand TEXT,
  image_path TEXT,
  found_location TEXT NOT NULL,
  possible_locations_json TEXT NOT NULL DEFAULT '[]',
  found_date TEXT NOT NULL,
  found_time TEXT,
  distinctive_features TEXT,
  custody_location TEXT,
  custody_type TEXT DEFAULT 'FINDER_HAND',
  incident_lat REAL,
  incident_lng REAL,
  is_suspicious INTEGER NOT NULL DEFAULT 0,
  moderation_note TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'MATCHED', 'RECOVERED', 'CLOSED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_found_items_user ON found_items(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_found_items_status ON found_items(status);
CREATE INDEX IF NOT EXISTS idx_found_items_category ON found_items(category);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL CHECK (report_type IN ('LOST', 'FOUND')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'INVESTIGATING', 'MATCHED', 'CLAIM_IN_PROGRESS', 'RECOVERED', 'CLOSED', 'DUPLICATE_MERGED')
  ),
  raw_title TEXT NOT NULL,
  raw_description TEXT NOT NULL,
  public_summary TEXT,
  category TEXT,
  sub_category TEXT,
  brand TEXT,
  model TEXT,
  primary_colors_json TEXT NOT NULL DEFAULT '[]',
  material TEXT,
  size_estimate TEXT,
  distinguishing_marks_json TEXT NOT NULL DEFAULT '[]',
  missing_info_json TEXT NOT NULL DEFAULT '[]',
  incident_location_text TEXT NOT NULL,
  possible_locations_json TEXT NOT NULL DEFAULT '[]',
  incident_lat REAL,
  incident_lng REAL,
  incident_zone TEXT,
  movement_clues_json TEXT NOT NULL DEFAULT '[]',
  custody_location_text TEXT,
  custody_lat REAL,
  custody_lng REAL,
  custody_type TEXT NOT NULL DEFAULT 'N_A' CHECK (custody_type IN ('N_A', 'FINDER_HAND', 'DESK', 'SECURITY')),
  event_time_start TEXT NOT NULL,
  event_time_end TEXT,
  semantic_embedding_json TEXT,
  visual_embedding_json TEXT,
  is_suspicious INTEGER NOT NULL DEFAULT 0,
  moderation_note TEXT,
  ai_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (ai_status IN ('PENDING', 'RUNNING', 'COMPLETED', 'PARTIAL_ERROR', 'FALLBACK_COMPLETED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_items_type_status ON items(report_type, status);
CREATE INDEX IF NOT EXISTS idx_items_reporter ON items(reporter_id);
CREATE INDEX IF NOT EXISTS idx_items_category ON items(category);

CREATE TABLE IF NOT EXISTS item_images (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  original_path TEXT NOT NULL,
  public_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  dhash TEXT,
  color_histogram_json TEXT,
  vision_traits_json TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_item_images_item ON item_images(item_id);

CREATE TABLE IF NOT EXISTS item_private_facts (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  fact_type TEXT NOT NULL CHECK (fact_type IN ('USER_SECRET', 'AI_HIDDEN_DETAIL', 'SERIAL_HASH')),
  question_hint TEXT NOT NULL,
  secret_value TEXT NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public = 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_private_facts_item ON item_private_facts(item_id);

CREATE TABLE IF NOT EXISTS duplicate_clusters (
  id TEXT PRIMARY KEY,
  canonical_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL CHECK (report_type IN ('LOST', 'FOUND')),
  status TEXT NOT NULL DEFAULT 'SUSPECTED' CHECK (status IN ('SUSPECTED', 'CONFIRMED', 'DISMISSED')),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS duplicate_cluster_members (
  id TEXT PRIMARY KEY,
  cluster_id TEXT NOT NULL REFERENCES duplicate_clusters(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  similarity_score REAL NOT NULL,
  adjudication_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(cluster_id, item_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  lost_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  found_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  visual_score REAL NOT NULL DEFAULT 0,
  semantic_score REAL NOT NULL DEFAULT 0,
  characteristics_score REAL NOT NULL DEFAULT 0,
  location_score REAL NOT NULL DEFAULT 0,
  temporal_score REAL NOT NULL DEFAULT 0,
  overall_score REAL NOT NULL DEFAULT 0,
  classification TEXT NOT NULL DEFAULT 'Possible Match',
  match_score REAL,
  match_status TEXT,
  explanation_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISMISSED', 'CLAIMED', 'RESOLVED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(lost_item_id, found_item_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_lost ON matches(lost_item_id, overall_score DESC);
CREATE INDEX IF NOT EXISTS idx_matches_found ON matches(found_item_id, overall_score DESC);

CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY,
  match_id TEXT REFERENCES matches(id) ON DELETE SET NULL,
  found_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  claimant_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'CHALLENGE_PENDING' CHECK (
    status IN (
      'CHALLENGE_PENDING',
      'SUBMITTED',
      'AI_RECOMMENDED_PASS',
      'REVIEW_NEEDED',
      'HIGH_RISK_REJECT_REC',
      'APPROVED',
      'REJECTED',
      'HANDOVER_SCHEDULED',
      'RECOVERED',
      'DISPUTED'
    )
  ),
  ai_verification_score REAL,
  ai_recommendation_json TEXT,
  verification_attempts INTEGER NOT NULL DEFAULT 0,
  verification_history_json TEXT NOT NULL DEFAULT '[]',
  proof_file_path TEXT,
  claimant_statement TEXT,
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  human_decision_notes TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_claims_found_item ON claims(found_item_id);
CREATE INDEX IF NOT EXISTS idx_claims_claimant ON claims(claimant_id);

CREATE TABLE IF NOT EXISTS verification_challenges (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  source_fact_id TEXT REFERENCES item_private_facts(id) ON DELETE SET NULL,
  question_order INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  expected_criteria TEXT NOT NULL,
  claimant_answer TEXT,
  ai_match_score REAL,
  ai_grading_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS claim_messages (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_alias TEXT NOT NULL,
  message_body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recovery_handovers (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL UNIQUE REFERENCES claims(id) ON DELETE CASCADE,
  hub_id TEXT REFERENCES safe_hubs(id) ON DELETE SET NULL,
  hub_name TEXT NOT NULL,
  hub_address TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  otp_expires_at TEXT NOT NULL,
  confirmed_by_finder_at TEXT,
  confirmed_by_claimant_at TEXT,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS investigation_runs (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  trigger_event TEXT NOT NULL CHECK (trigger_event IN ('CREATED', 'UPDATED', 'CLAIM_INITIATED', 'MANUAL')),
  status TEXT NOT NULL DEFAULT 'RUNNING' CHECK (status IN ('RUNNING', 'COMPLETED', 'PARTIAL_ERROR')),
  error_message TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_runs_item ON investigation_runs(item_id, started_at DESC);

CREATE TABLE IF NOT EXISTS agent_logs (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES investigation_runs(id) ON DELETE CASCADE,
  agent_name TEXT NOT NULL,
  step_order INTEGER NOT NULL,
  tool_calls_json TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'SKIPPED', 'FAILED', 'FALLBACK')),
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recoveries (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  claim_id TEXT REFERENCES claims(id) ON DELETE SET NULL,
  recovery_status TEXT NOT NULL DEFAULT 'REPORTED' CHECK (
    recovery_status IN (
      'REPORTED',
      'POTENTIAL_MATCH_FOUND',
      'VERIFICATION_PENDING',
      'VERIFICATION_APPROVED',
      'AWAITING_HANDOVER',
      'RECOVERED',
      'CLOSED',
      'PENDING',
      'SCHEDULED',
      'CANCELLED'
    )
  ),
  history_json TEXT NOT NULL DEFAULT '[]',
  recovered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recoveries_match ON recoveries(match_id);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'SYSTEM',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  message TEXT,
  link_url TEXT,
  dedupe_key TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
