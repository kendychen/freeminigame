-- 0046_tc_owner.sql — gắn chủ sở hữu cho giải Team Challenge.
-- Trước đây tc_events không có owner (tạo ẩn danh qua link). Thêm owner_id để
-- Bảng điều khiển liệt kê được "giải của tôi". Giải cũ (NULL) vẫn xem qua link.

ALTER TABLE tc_events
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tc_owner ON tc_events(owner_id, created_at DESC);
