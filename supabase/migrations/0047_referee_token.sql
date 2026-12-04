-- 0047_referee_token.sql — link riêng cho trọng tài (chấm điểm trên máy khác).
-- Host vẫn giữ toàn quyền; trọng tài chỉ được: bắt đầu, ghi điểm, tạm dừng,
-- chuyển nội dung, kết thúc, tie-break, xử thiếu VĐV.

ALTER TABLE tc_events ADD COLUMN IF NOT EXISTS referee_token TEXT;

-- Giải cũ: sinh token để có link trọng tài ngay.
UPDATE tc_events
SET referee_token = replace(gen_random_uuid()::text, '-', '')
WHERE referee_token IS NULL;

CREATE INDEX IF NOT EXISTS idx_tc_referee ON tc_events(referee_token);
