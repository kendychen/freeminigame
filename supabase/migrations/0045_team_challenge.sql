-- 0045_team_challenge.sql — Pickleball Team Challenge
-- 8 đội × 4 VĐV (2 Nam + 2 Nữ). Mỗi trận 3 nội dung × 10 phút = 30 phút,
-- điểm cộng dồn qua cả 3 nội dung; bằng điểm → tie-break Đôi Nam Nữ 5 điểm.
-- Một dòng / giải, state để dạng JSONB giống pair_sessions.

CREATE TABLE IF NOT EXISTS tc_events (
  code TEXT PRIMARY KEY,
  host_token TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Pickleball Team Challenge',
  status TEXT NOT NULL DEFAULT 'lobby'
    CHECK (status IN ('lobby', 'drawn', 'live', 'done', 'closed')),
  team_count INT NOT NULL DEFAULT 8 CHECK (team_count BETWEEN 2 AND 16),
  male_per_team INT NOT NULL DEFAULT 2 CHECK (male_per_team BETWEEN 1 AND 6),
  female_per_team INT NOT NULL DEFAULT 2 CHECK (female_per_team BETWEEN 1 AND 6),
  team_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  players JSONB NOT NULL DEFAULT '[]'::jsonb,
  teams JSONB NOT NULL DEFAULT '[]'::jsonb,
  draw JSONB,
  matches JSONB NOT NULL DEFAULT '[]'::jsonb,
  live JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + interval '14 days'),
  CHECK (jsonb_array_length(players) <= 200),
  CHECK (expires_at <= NOW() + interval '30 days')
);

CREATE INDEX IF NOT EXISTS idx_tc_expires ON tc_events(expires_at);

ALTER TABLE tc_events ENABLE ROW LEVEL SECURITY;

-- Public read: ai có link cũng xem được (giống pair_sessions).
DROP POLICY IF EXISTS "tc_select" ON tc_events;
CREATE POLICY "tc_select" ON tc_events FOR SELECT USING (TRUE);

-- Ghi chỉ qua service_role (route handler), host_token kiểm tra trong code.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'tc_events'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE tc_events';
  END IF;
END $$;
