import { NextResponse } from "next/server";
import { customAlphabet } from "nanoid";
import { createServiceClient } from "@/lib/supabase/service";
import {
  addPoints,
  addTiebreakPoint,
  assignPlayer,
  autoAssignAll,
  buildFixtures,
  elapsedMsOf,
  finalizeSegment,
  finishMatch,
  isDrawComplete,
  isValidGender,
  isValidLevel,
  pickGroupForDraw,
  progressBracket,
  teamOfPlayer,
} from "@/lib/tc/rules";
import type {
  TcDrawInfo,
  TcLive,
  TcMatch,
  TcMatchLive,
  TcPlayer,
  TcTeam,
} from "@/lib/tc/types";

export const dynamic = "force-dynamic";

const FIELDS =
  "code, title, status, team_count, male_per_team, female_per_team, team_names, players, teams, draw, matches, live, created_at, updated_at, expires_at";

const idGen = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 10);
const tokenGen = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 12);

interface Body {
  action?: string;
  hostToken?: string;
  name?: string;
  gender?: string;
  level?: string;
  playerId?: string;
  playerToken?: string;
  teamToken?: string;
  teamNo?: number;
  refereeToken?: string;
  matchId?: string;
  side?: "a" | "b";
  delta?: number;
  scoreA?: number;
  scoreB?: number;
  segments?: Array<{ a?: number; b?: number }>;
}

interface Row {
  code: string;
  title: string;
  status: string;
  team_count: number;
  male_per_team: number;
  female_per_team: number;
  team_names: string[] | null;
  players: TcPlayer[] | null;
  teams: TcTeam[] | null;
  draw: TcDrawInfo | null;
  matches: TcMatch[] | null;
  live: TcLive | null;
  created_at: string;
  updated_at: string;
  expires_at: string;
  host_token: string;
  referee_token?: string | null;
}

const bad = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
const nowIso = () => new Date().toISOString();

function randomSeed(): number {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === "function") {
    return c.getRandomValues(new Uint32Array(1))[0]! >>> 0;
  }
  return Math.floor(Math.random() * 2 ** 32) >>> 0;
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ code: string }> },
) {
  const { code } = await ctx.params;
  let body: Body = {};
  try {
    body = (await req.json()) as Body;
  } catch {
    return bad("bad_json");
  }

  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return bad("backend_unconfigured", 503);
  }

  const { data, error } = await sb
    .from("tc_events")
    .select(`${FIELDS}, host_token, referee_token`)
    .eq("code", code)
    .maybeSingle();
  if (error) return bad(error.message, 500);
  if (!data) return bad("not_found", 404);
  const row = data as unknown as Row;
  if (new Date(row.expires_at).getTime() < Date.now()) return bad("expired", 410);

  const action = (body.action ?? "").trim();
  // VĐV tự bấm (join/self-draw) — không cần token. Trọng tài chỉ được các thao
  // tác điều hành trận. Việc quản lý giải (reset, bốc nốt, xoá người) chỉ host.
  const PUBLIC_ACTIONS = new Set(["join", "self-draw", "team-draw", "draw"]);
  const REFEREE_ACTIONS = new Set([
    "start",
    "score",
    "set-score",
    "pause",
    "resume",
    "segment",
    "next-segment",
    "finish",
    "tiebreak",
    "forfeit",
  ]);
  const hostOk = body.hostToken === row.host_token;
  const refereeOk =
    Boolean(row.referee_token) && body.refereeToken === row.referee_token;
  if (!PUBLIC_ACTIONS.has(action)) {
    const allowed = REFEREE_ACTIONS.has(action) ? hostOk || refereeOk : hostOk;
    if (!allowed) return bad("forbidden", 403);
  }

  let players: TcPlayer[] = Array.isArray(row.players) ? row.players : [];
  let teams: TcTeam[] = Array.isArray(row.teams) ? row.teams : [];
  let matches: TcMatch[] = Array.isArray(row.matches) ? row.matches : [];
  let live: TcLive | null = row.live ?? null;
  let draw: TcDrawInfo | null = row.draw ?? null;
  let status = row.status;

  // Đồng hồ chạy RIÊNG cho từng trận → nhiều trận song song được.
  const targetId = (body.matchId ?? "").trim();
  const targetMatch = targetId
    ? matches.find((m) => m.id === targetId) ?? null
    : null;
  if (targetId && !targetMatch) return bad("match_not_found", 404);
  let mLive: TcMatchLive | null = targetMatch?.live ?? null;

  /**
   * Sinh lịch đấu sau khi TẤT CẢ đội đã bốc xong bảng.
   * Không đụng vào lịch đã có kết quả (giải đang đấu dở của bản cũ) để không
   * xoá tỷ số đã ghi.
   */
  const buildFixturesIfClean = () => {
    const alreadyScored = matches.some(
      (m) => m.status !== "pending" || m.scoreA > 0 || m.scoreB > 0,
    );
    if (matches.length > 0 && alreadyScored) return;
    matches = buildFixtures(teams);
    if (status !== "live" && status !== "done") status = "drawn";
  };

  switch (action) {
    case "join": {
      const name = (body.name ?? "").trim().slice(0, 40);
      const gender = (body.gender ?? "").toUpperCase();
      const level = (body.level ?? "B").toUpperCase();
      if (!name || !isValidGender(gender) || !isValidLevel(level)) {
        return bad("invalid_player");
      }
      if (status !== "lobby") return bad("join_closed", 409);
      if (players.length >= 200) return bad("full", 409);
      if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        return bad("duplicate_name", 409);
      }
      players = [
        ...players,
        { id: idGen(), name, gender, level, joinedAt: Date.now() },
      ];
      break;
    }

    case "remove-player": {
      players = players.filter((p) => p.id !== body.playerId);
      break;
    }

    case "rename-player": {
      // Host sửa tên khi ghi nhầm. Đổi giới tính/trình chỉ khi chưa vào đội.
      const p = players.find((x) => x.id === body.playerId);
      if (!p) return bad("player_not_found", 404);
      const name = (body.name ?? "").trim().slice(0, 40);
      if (!name) return bad("invalid_name");
      if (
        players.some(
          (x) => x.id !== p.id && x.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        return bad("duplicate_name", 409);
      }
      const level = (body.level ?? "").toUpperCase();
      const gender = (body.gender ?? "").toUpperCase();
      const assigned = teams.some((t) => t.members.includes(p.id));
      if ((level || gender) && assigned) return bad("assigned_locked", 409);
      if (level && !isValidLevel(level)) return bad("invalid_level");
      if (gender && !isValidGender(gender)) return bad("invalid_gender");
      players = players.map((x) =>
        x.id === p.id
          ? {
              ...x,
              name,
              level: level ? (level as "A" | "B") : x.level,
              gender: gender ? (gender as "M" | "F") : x.gender,
            }
          : x,
      );
      break;
    }

    case "reset": {
      teams = [];
      matches = [];
      draw = null;
      live = null;
      status = "lobby";
      break;
    }

    case "ensure-tokens": {
      // Host tạo link riêng cho những VĐV chưa có token (giải cũ).
      if (status !== "lobby" && status !== "drawn") break;
      players = players.map((p) => (p.token ? p : { ...p, token: tokenGen() }));
      break;
    }

    case "self-draw": {
      const playerToken = (body.playerToken ?? "").trim();
      if (!playerToken) return bad("need_token", 403);
      const player = players.find((p) => p.token === playerToken);
      if (!player) return bad("invalid_token", 403);
      // Token quyết định danh tính: không cho bốc hộ người khác.
      if (body.playerId && body.playerId !== player.id) {
        return bad("token_mismatch", 403);
      }
      // Đã có đội rồi → trả nguyên trạng (bấm lại không đổi đội).
      if (teamOfPlayer(teams, player.id)) break;
      const byId = new Map(players.map((p) => [p.id, p]));
      const names = Array.isArray(row.team_names) ? row.team_names : [];
      const seed = randomSeed();
      const res = assignPlayer(player, teams, row.team_count, names, byId, seed);
      if (!res) return bad("no_slot", 409);
      teams = res.teams;
      const complete = isDrawComplete(teams, row.team_count, players);
      if (complete) {
        status = "drawn";
      }
      draw = { at: nowIso(), seed, lastTeam: res.teamNo, done: complete };
      break;
    }

    case "auto-fill": {
      const names = Array.isArray(row.team_names) ? row.team_names : [];
      const seed = randomSeed();
      const res = autoAssignAll(players, teams, row.team_count, names, seed);
      teams = res.teams;
      const complete = isDrawComplete(teams, row.team_count, players);
      if (complete) {
        status = "drawn";
      }
      draw = { at: nowIso(), seed, lastTeam: null, done: complete };
      break;
    }

    case "draw": {
      // Tương thích cũ: coi như bốc nốt toàn bộ.
      const names = Array.isArray(row.team_names) ? row.team_names : [];
      const seed = randomSeed();
      const res = autoAssignAll(players, teams, row.team_count, names, seed);
      teams = res.teams;
      const complete = isDrawComplete(teams, row.team_count, players);
      if (complete) {
        status = "drawn";
      }
      draw = { at: nowIso(), seed, lastTeam: null, done: complete };
      break;
    }

    case "team-draw":
    case "team-draw-one": {
      // team-draw: đại diện đội tự bốc bằng link riêng của đội.
      // team-draw-one: host bốc hộ đúng 1 đội (không cần link của đội đó).
      let team: TcTeam | undefined;
      if (action === "team-draw") {
        const tok = (body.teamToken ?? "").trim();
        if (!tok) return bad("need_team_token", 403);
        team = teams.find((x) => x.token === tok);
        if (!team) return bad("invalid_team_token", 403);
      } else {
        const no = Math.trunc(Number(body.teamNo ?? 0));
        team = teams.find((x) => x.no === no);
        if (!team) return bad("team_not_found", 404);
      }
      if (team.group) break; // đã bốc rồi → giữ nguyên, không đổi được
      const teamNo = team.no;
      const pick = pickGroupForDraw(teams, row.team_count, randomSeed());
      if (!pick) return bad("no_group_slot", 409);
      teams = teams.map((x) => (x.no === teamNo ? { ...x, group: pick } : x));
      // CHỈ sinh lịch đấu khi tất cả các đội đã bốc xong bảng.
      if (teams.every((x) => x.group)) buildFixturesIfClean();
      break;
    }

    case "team-draw-all": {
      // Host bốc hộ tất cả đội còn lại, thứ tự ngẫu nhiên.
      for (let guard = 0; guard <= teams.length; guard++) {
        const missing = teams.filter((x) => !x.group);
        if (missing.length === 0) break;
        const target = missing[randomSeed() % missing.length]!;
        const pick = pickGroupForDraw(teams, row.team_count, randomSeed());
        if (!pick) break;
        teams = teams.map((x) => (x.no === target.no ? { ...x, group: pick } : x));
      }
      if (teams.length > 0 && teams.every((x) => x.group)) buildFixturesIfClean();
      break;
    }

    case "reset-groups": {
      // Huỷ kết quả bốc bảng để bốc lại. Phải chưa có trận nào bắt đầu.
      if (matches.some((m) => m.status !== "pending")) {
        return bad("match_started", 409);
      }
      teams = teams.map((x) => (x.group ? { ...x, group: undefined } : x));
      matches = [];
      if (status !== "lobby") status = "drawn";
      break;
    }

    case "start": {
      const m = targetMatch;
      if (!m) return bad("match_not_found", 404);
      if (m.teamA === 0 || m.teamB === 0) return bad("match_not_ready", 409);
      if (m.status === "done") return bad("match_done", 409);
      mLive = {
        segIdx: 0,
        startedAt: nowIso(),
        accumMs: 0,
        pausedAt: null,
        tiebreak: false,
      };
      matches = matches.map((x) =>
        x.id === m.id ? { ...x, status: "live" as const } : x,
      );
      status = "live";
      break;
    }

    case "pause": {
      if (!targetMatch || !mLive) return bad("match_not_started", 409);
      if (mLive.pausedAt || !mLive.startedAt) break;
      mLive = {
        ...mLive,
        accumMs: elapsedMsOf(mLive, Date.now()),
        startedAt: null,
        pausedAt: nowIso(),
      };
      break;
    }

    case "resume": {
      if (!targetMatch || !mLive) return bad("match_not_started", 409);
      if (!mLive.pausedAt) break;
      mLive = { ...mLive, startedAt: nowIso(), pausedAt: null };
      break;
    }

    case "score": {
      if (!targetMatch || !mLive) return bad("match_not_started", 409);
      const side = body.side === "b" ? "b" : "a";
      const delta = Math.max(-20, Math.min(20, body.delta ?? 1));
      const tb = Boolean(mLive.tiebreak);
      matches = matches.map((m) =>
        m.id === targetId
          ? tb
            ? addTiebreakPoint(m, side, delta)
            : addPoints(m, side, delta)
          : m,
      );
      break;
    }

    case "set-score": {
      // Nhập tay tỷ số (khi tính điểm bằng app ngoài). Gửi kèm `segments` để
      // ghi tỷ số từng đôi; tổng trận sẽ = tổng 3 đôi.
      if (!targetMatch) return bad("match_not_found", 404);

      const rawSegs = Array.isArray(body.segments) ? body.segments : null;
      let a: number;
      let b: number;
      let segments: { a: number; b: number }[] | null = null;

      if (rawSegs && rawSegs.length > 0) {
        const parsed = rawSegs.slice(0, 3).map((s) => ({
          a: Math.trunc(Number(s?.a ?? 0)),
          b: Math.trunc(Number(s?.b ?? 0)),
        }));
        const invalid = parsed.some(
          (s) =>
            !Number.isFinite(s.a) ||
            !Number.isFinite(s.b) ||
            s.a < 0 ||
            s.b < 0 ||
            s.a > 200 ||
            s.b > 200,
        );
        if (invalid) return bad("invalid_score");
        let ca = 0;
        let cb = 0;
        segments = parsed.map((s) => {
          ca += s.a;
          cb += s.b;
          return { a: ca, b: cb };
        });
        a = ca;
        b = cb;
      } else {
        a = Math.trunc(Number(body.scoreA));
        b = Math.trunc(Number(body.scoreB));
        if (!Number.isFinite(a) || !Number.isFinite(b)) return bad("invalid_score");
        if (a < 0 || b < 0 || a > 200 || b > 200) return bad("invalid_score");
      }

      const next = finishMatch(
        { ...targetMatch, scoreA: a, scoreB: b },
        false,
      );
      matches = matches.map((m) =>
        m.id === targetMatch.id
          ? {
              ...next,
              segments: segments ?? m.segments,
              // Hoà thì chưa chốt thắng, để trọng tài nhập tiếp/tie-break.
              status: next.winner === null ? "live" : "done",
              note: m.note ?? "Nhập tay",
            }
          : m,
      );
      // Dừng đồng hồ của riêng trận này.
      if (mLive) {
        mLive = {
          ...mLive,
          accumMs: elapsedMsOf(mLive, Date.now()),
          startedAt: null,
          pausedAt: nowIso(),
        };
      }
      break;
    }

    case "segment":
    case "next-segment": {
      if (!targetMatch || !mLive) return bad("match_not_started", 409);
      const idx = mLive.segIdx ?? 0;
      // Chốt điểm nội dung hiện tại (nếu chưa chốt).
      matches = matches.map((m) =>
        m.id === targetId && m.segments.length <= idx ? finalizeSegment(m) : m,
      );
      if (idx >= 2) {
        // Nội dung cuối: dừng đồng hồ, chờ trọng tài bấm Kết thúc trận.
        mLive = {
          ...mLive,
          accumMs: elapsedMsOf(mLive, Date.now()),
          startedAt: null,
          pausedAt: nowIso(),
        };
      } else {
        // Sang nội dung kế và BẮT ĐẦU đồng hồ mới từ 10:00.
        mLive = {
          ...mLive,
          segIdx: idx + 1,
          startedAt: nowIso(),
          accumMs: 0,
          pausedAt: null,
        };
      }
      break;
    }

    case "finish": {
      if (!targetMatch || !mLive) return bad("match_not_started", 409);
      const cur = matches.find((m) => m.id === targetId);
      if (!cur) return bad("match_not_found", 404);
      const done = finishMatch(cur, Boolean(mLive.tiebreak));
      if (done.winner === null) return bad("need_tiebreak", 409);
      matches = matches.map((m) => (m.id === done.id ? done : m));
      // Dừng đồng hồ của riêng trận này (các trận khác vẫn chạy).
      mLive = {
        ...mLive,
        accumMs: elapsedMsOf(mLive, Date.now()),
        startedAt: null,
        pausedAt: nowIso(),
      };
      break;
    }

    case "tiebreak": {
      if (!targetMatch || !mLive) return bad("match_not_started", 409);
      matches = matches.map((m) =>
        m.id === targetId
          ? {
              ...finalizeSegment(m),
              tb: { a: 0, b: 0 },
              note: m.note ?? "Tie-break Đôi Nam Nữ (5 điểm)",
            }
          : m,
      );
      mLive = { ...mLive, tiebreak: true };
      break;
    }

    case "forfeit": {
      if (!targetMatch || !mLive) return bad("match_not_started", 409);
      const side = body.side === "b" ? "b" : "a";
      const opponent = side === "a" ? "b" : "a";
      matches = matches.map((m) =>
        m.id === targetId
          ? {
              ...addPoints(m, opponent, 5),
              note: "Đối thủ thiếu VĐV: +5 điểm (nội dung không tính cho đội thiếu)",
            }
          : m,
      );
      break;
    }

    default:
      return bad("unknown_action");
  }

  // Mỗi đội luôn có token riêng để gửi link bốc bảng.
  teams = teams.map((t) => (t.token ? t : { ...t, token: tokenGen() }));

  if (targetId && mLive) {
    const snapshot = mLive;
    matches = matches.map((m) =>
      m.id === targetId ? { ...m, live: snapshot } : m,
    );
  }

  if (teams.length >= 4 && matches.length > 0) {
    matches = progressBracket(matches, teams);
  }

  const patch = {
    players,
    teams,
    matches,
    live,
    draw,
    status,
    updated_at: nowIso(),
  };
  const { error: upErr } = await sb
    .from("tc_events")
    .update(patch)
    .eq("code", code);
  if (upErr) return bad(upErr.message, 500);

  const { host_token: _omit, referee_token: _omitRef, ...rest } = row;
  // Chỉ host thấy token VĐV; người chơi/khán giả nhận state đã khử token.
  const hostVerified = body.hostToken === row.host_token;
  const safePlayers = hostVerified
    ? players
    : players.map((p) => ({ ...p, token: undefined }));
  const safeTeams = hostVerified
    ? teams
    : teams.map((t) => ({ ...t, token: undefined }));
  return NextResponse.json(
    { ...rest, ...patch, players: safePlayers, teams: safeTeams, isHost: hostVerified },
    { headers: { "Cache-Control": "no-store" } },
  );
}
