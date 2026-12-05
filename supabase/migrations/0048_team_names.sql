-- 0048_team_names.sql — đổi tên đội mặc định "Đội N" → "Team N" cho giải đã tạo.
-- Chỉ đụng tên đúng dạng "Đội <số>"; tên do BTC tự đặt được giữ nguyên.

UPDATE tc_events
SET teams = sub.new_teams
FROM (
  SELECT
    code,
    COALESCE(
      jsonb_agg(
        CASE
          WHEN (t.value ->> 'name') ~ '^Đội [0-9]+$'
            THEN jsonb_set(
              t.value,
              '{name}',
              to_jsonb(replace(t.value ->> 'name', 'Đội ', 'Team '))
            )
          ELSE t.value
        END
        ORDER BY t.ord
      ),
      '[]'::jsonb
    ) AS new_teams
  FROM tc_events e
  CROSS JOIN LATERAL jsonb_array_elements(e.teams) WITH ORDINALITY AS t(value, ord)
  WHERE jsonb_array_length(e.teams) > 0
  GROUP BY e.code
) AS sub
WHERE tc_events.code = sub.code
  AND tc_events.teams IS DISTINCT FROM sub.new_teams;
