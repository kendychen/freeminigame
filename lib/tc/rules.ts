import {
  MATCH_MS,
  SEGMENT_MS,
  TIEBREAK_TARGET,
  type TcGender,
  type TcLevel,
  type TcMatch,
  type TcPlayer,
  type TcTeam,
} from "./types";

/** RNG tất định (mulberry32) — cùng seed luôn ra cùng kết quả. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleSeeded<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/**
 * Quay ra đội kế tiếp: bốc ngẫu nhiên `malePerTeam` nam + `femalePerTeam` nữ
 * trong số người CHƯA được chia. Trả null nếu không đủ người.
 *
 * Không precompute cả bảng: mỗi lượt chỉ rút từ pool hiện tại nên không ai đọc
 * trước được kết quả (bảng tc_events cho SELECT công khai).
 */
/**
 * Quay ra đội kế tiếp: mỗi giới lấy đúng quota trình A/B (2 người → 1 A + 1 B),
 * bốc ngẫu nhiên trong số người CHƯA được chia. Trả null nếu không đủ người.
 *
 * Không precompute cả bảng: mỗi lượt chỉ rút từ pool hiện tại nên không ai đọc
 * trước được kết quả (bảng tc_events cho SELECT công khai).
 */
export function drawNextTeam(
  players: TcPlayer[],
  takenIds: Set<string>,
  malePerTeam: number,
  femalePerTeam: number,
  seed: number,
): string[] | null {
  const pool = players.filter((p) => !takenIds.has(p.id));

  const pickFor = (gender: TcGender, count: number, offset: number): string[] | null => {
    const quota = levelQuota(count);
    const buckets = new Map<TcLevel, TcPlayer[]>();
    for (const p of pool) {
      if (p.gender !== gender) continue;
      const key: TcLevel = p.level === "A" ? "A" : "B";
      const arr = buckets.get(key) ?? [];
      arr.push(p);
      buckets.set(key, arr);
    }
    const queueA = shuffleSeeded(buckets.get("A") ?? [], (seed + offset) >>> 0);
    const queueB = shuffleSeeded(buckets.get("B") ?? [], (seed + offset + 1009) >>> 0);

    const out: string[] = [];
    for (let i = 0; i < quota.a && queueA.length > 0; i++) out.push(queueA.shift()!.id);
    for (let i = 0; i < quota.b && queueB.length > 0; i++) out.push(queueB.shift()!.id);
    // Trình này thiếu người → bù bằng trình còn lại, không để đội thiếu slot.
    while (out.length < count) {
      const next = queueA.shift() ?? queueB.shift();
      if (!next) return null;
      out.push(next.id);
    }
    return out;
  };

  const males = pickFor("M", malePerTeam, 17);
  if (!males) return null;
  const females = pickFor("F", femalePerTeam, 7919);
  if (!females) return null;
  return [...males, ...females];
}

/** Chia `n` slot cho 2 trình sao cho lệch nhau tối đa 1 (2 → 1 A + 1 B). */
export function levelQuota(n: number): { a: number; b: number } {
  const a = Math.ceil(n / 2);
  return { a, b: n - a };
}

export interface TcSlot {
  gender: TcGender;
  level: TcLevel;
}

/** 4 slot cố định của một đội: Nam A, Nam B, Nữ A, Nữ B. */
export const TEAM_SLOTS: readonly TcSlot[] = [
  { gender: "M", level: "A" },
  { gender: "M", level: "B" },
  { gender: "F", level: "A" },
  { gender: "F", level: "B" },
];

/** Slot còn trống của 1 đội, suy ra từ giới tính + trình của các thành viên. */
export function openSlotsOf(
  team: TcTeam | undefined,
  byId: Map<string, TcPlayer>,
): TcSlot[] {
  const open: TcSlot[] = [...TEAM_SLOTS];
  for (const id of team?.members ?? []) {
    const p = byId.get(id);
    if (!p) continue;
    const i = open.findIndex((s) => s.gender === p.gender && s.level === p.level);
    if (i >= 0) open.splice(i, 1);
  }
  return open;
}

export function teamOfPlayer(teams: TcTeam[], playerId: string): TcTeam | null {
  return teams.find((t) => t.members.includes(playerId)) ?? null;
}

function withMember(
  teams: TcTeam[],
  no: number,
  playerId: string,
  teamNames: string[],
): TcTeam[] {
  const exists = teams.find((t) => t.no === no);
  if (exists) {
    return teams.map((t) =>
      t.no === no ? { ...t, members: [...t.members, playerId] } : t,
    );
  }
  const created: TcTeam = {
    no,
    name: teamNames[no - 1] || `Team ${no}`,
    members: [playerId],
  };
  return [...teams, created].sort((a, b) => a.no - b.no);
}

/**
 * Các đội còn nhận được người này: ưu tiên đội còn đúng slot (giới tính + trình),
 * nếu hết mới cho vào slot khác trình cùng giới (tránh kẹt khi danh sách lệch).
 */
export function teamsAccepting(
  teams: TcTeam[],
  teamCount: number,
  byId: Map<string, TcPlayer>,
  player: TcPlayer,
): number[] {
  const exact: number[] = [];
  const fallback: number[] = [];
  for (let no = 1; no <= teamCount; no++) {
    const open = openSlotsOf(teams.find((t) => t.no === no), byId);
    if (open.some((s) => s.gender === player.gender && s.level === player.level)) {
      exact.push(no);
    } else if (open.some((s) => s.gender === player.gender)) {
      fallback.push(no);
    }
  }
  return exact.length > 0 ? exact : fallback;
}

/**
 * Tự bốc: gán 1 người vào đội ngẫu nhiên trong các đội còn slot phù hợp.
 * Trả null khi không còn chỗ.
 */
export function assignPlayer(
  player: TcPlayer,
  teams: TcTeam[],
  teamCount: number,
  teamNames: string[],
  byId: Map<string, TcPlayer>,
  seed: number,
): { teams: TcTeam[]; teamNo: number } | null {
  // Đã có đội → giữ nguyên (bấm lại không đổi đội, không nhân bản).
  const existing = teamOfPlayer(teams, player.id);
  if (existing) return { teams, teamNo: existing.no };
  const options = teamsAccepting(teams, teamCount, byId, player);
  if (options.length === 0) return null;
  const chosen = shuffleSeeded(options, seed)[0]!;
  return {
    teams: withMember(teams, chosen, player.id, teamNames),
    teamNo: chosen,
  };
}

/** Host bấm "bốc nốt": gán toàn bộ người chưa có đội vào slot còn trống. */
export function autoAssignAll(
  players: TcPlayer[],
  teams: TcTeam[],
  teamCount: number,
  teamNames: string[],
  seed: number,
): { teams: TcTeam[]; assigned: number } {
  const byId = new Map(players.map((p) => [p.id, p]));
  let cur = teams;
  let assigned = 0;
  // Mỗi vòng gán được 1 người; chặn trên bằng số người để không lặp vô hạn.
  for (let step = 0; step < players.length + 1; step++) {
    const taken = takenIdsOf(cur);
    const remaining = players.filter((p) => !taken.has(p.id));
    if (remaining.length === 0) break;
    const order = shuffleSeeded(remaining, (seed + step * 7919) >>> 0);
    let progressed = false;
    for (const p of order) {
      const res = assignPlayer(
        p,
        cur,
        teamCount,
        teamNames,
        byId,
        (seed + step * 104729 + p.joinedAt) >>> 0,
      );
      if (res) {
        cur = res.teams;
        assigned += 1;
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }
  return { teams: cur, assigned };
}

/** Đã xếp xong toàn bộ slot của mọi đội chưa. */
export function isDrawComplete(
  teams: TcTeam[],
  teamCount: number,
  players: TcPlayer[],
): boolean {
  if (teams.length < teamCount) return false;
  const byId = new Map(players.map((p) => [p.id, p]));
  for (let no = 1; no <= teamCount; no++) {
    const t = teams.find((x) => x.no === no);
    if (!t) return false;
    if (openSlotsOf(t, byId).length > 0) return false;
  }
  return true;
}

export function takenIdsOf(teams: TcTeam[]): Set<string> {
  const out = new Set<string>();
  for (const t of teams) for (const id of t.members) out.add(id);
  return out;
}

/** Vòng tròn 1 lượt (circle method). Trả về mảng các vòng, mỗi vòng là các cặp. */
export function roundRobinRounds(list: number[]): Array<Array<[number, number]>> {
  const arr = [...list];
  if (arr.length < 2) return [];
  if (arr.length % 2 === 1) arr.push(-1); // -1 = đội nghỉ (bye)
  const n = arr.length;
  const rounds: Array<Array<[number, number]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i]!;
      const b = arr[n - 1 - i]!;
      if (a !== -1 && b !== -1) pairs.push([a, b]);
    }
    rounds.push(pairs);
    const fixed = arr[0]!;
    const rest = arr.slice(1);
    const last = rest.pop();
    if (last !== undefined) rest.unshift(last);
    arr.length = 0;
    arr.push(fixed, ...rest);
  }
  return rounds;
}

function emptyMatch(
  id: string,
  stage: TcMatch["stage"],
  group: "A" | "B" | null,
  round: number,
  teamA: number,
  teamB: number,
): TcMatch {
  return {
    id,
    stage,
    group,
    round,
    teamA,
    teamB,
    scoreA: 0,
    scoreB: 0,
    tb: null,
    segments: [],
    status: "pending",
    winner: null,
    note: null,
  };
}

/**
 * Bốc bảng A/B cho MỘT đội.
 *
 * Giữ "túi" slot còn trống đúng bằng nửa danh sách (bảng A = ceil, bảng B =
 * phần còn lại) rồi rút ngẫu nhiên 1 slot. Nhờ vậy mỗi lượt bốc là ngẫu nhiên
 * thật nhưng bốc hết vẫn cân bằng 2 bảng, không phụ thuộc thứ tự bấm.
 * Trả null khi đã hết slot (không nên xảy ra).
 */
export function pickGroupForDraw(
  teams: TcTeam[],
  teamCount: number,
  seed: number,
): "A" | "B" | null {
  const total = Math.max(teamCount, teams.length);
  if (total < 1) return null;
  const sizeA = Math.ceil(total / 2);
  const sizeB = total - sizeA;
  const takenA = teams.filter((t) => t.group === "A").length;
  const takenB = teams.filter((t) => t.group === "B").length;
  const bag: Array<"A" | "B"> = [];
  for (let i = takenA; i < sizeA; i++) bag.push("A");
  for (let i = takenB; i < sizeB; i++) bag.push("B");
  if (bag.length === 0) return null;
  return bag[(seed >>> 0) % bag.length]!;
}

/**
 * Sinh lịch đấu từ danh sách đội đã chia:
 * - 2 bảng (nửa đầu = A, nửa sau = B) đá vòng tròn 1 lượt
 * - Bán kết: Nhất A – Nhì B, Nhất B – Nhì A
 * - Tranh hạng ba: Hạng 3 A – Hạng 3 B (Series B)
 * - Chung kết: 2 đội thắng bán kết
 * Các trận knock-out tạo sẵn với teamA/teamB = 0 (chờ kết quả).
 */
export function buildFixtures(teams: TcTeam[]): TcMatch[] {
  if (teams.length < 2) return [];
  const nos = teams.map((t) => t.no).sort((a, b) => a - b);
  const half = Math.ceil(nos.length / 2);
  // Ưu tiên bảng do đại diện đội bốc. Chỉ dùng kết quả bốc khi TẤT CẢ đội đã
  // có bảng — còn thiếu thì chia nửa danh sách để 2 bảng không lệch.
  const allDrawn = teams.every((t) => t.group === "A" || t.group === "B");
  const drawnA = teams
    .filter((t) => t.group === "A")
    .map((t) => t.no)
    .sort((a, b) => a - b);
  const drawnB = teams
    .filter((t) => t.group === "B")
    .map((t) => t.no)
    .sort((a, b) => a - b);
  const groups: Array<{ key: "A" | "B"; teams: number[] }> =
    allDrawn && drawnA.length > 0 && drawnB.length > 0
      ? [
          { key: "A", teams: drawnA },
          { key: "B", teams: drawnB },
        ]
      : nos.length >= 4
        ? [
            { key: "A", teams: nos.slice(0, half) },
            { key: "B", teams: nos.slice(half) },
          ]
        : [{ key: "A", teams: nos }];

  const matches: TcMatch[] = [];
  for (const g of groups) {
    roundRobinRounds(g.teams).forEach((round, rIdx) => {
      round.forEach(([a, b], mIdx) => {
        matches.push(
          emptyMatch(
            `G${g.key}-R${rIdx + 1}-M${mIdx + 1}`,
            "group",
            g.key,
            rIdx + 1,
            a,
            b,
          ),
        );
      });
    });
  }

  if (groups.length === 2) {
    matches.push(emptyMatch("SF-1", "semi", null, 1, 0, 0));
    matches.push(emptyMatch("SF-2", "semi", null, 1, 0, 0));
    matches.push(emptyMatch("THIRD", "third", null, 1, 0, 0));
    matches.push(emptyMatch("FINAL", "final", null, 1, 0, 0));
  }
  return matches;
}

export interface TcStandingRow {
  team: number;
  played: number;
  wins: number;
  losses: number;
  points: number;
  scored: number;
  conceded: number;
  diff: number;
}

function blankRow(team: number): TcStandingRow {
  return {
    team,
    played: 0,
    wins: 0,
    losses: 0,
    points: 0,
    scored: 0,
    conceded: 0,
    diff: 0,
  };
}

/**
 * Bảng xếp hạng 1 bảng. Thắng 3 điểm, thua 0.
 * Thứ tự: điểm → đối đầu → hiệu số → tổng điểm ghi → số đội.
 */
export function computeStandings(
  teams: TcTeam[],
  matches: TcMatch[],
  group: "A" | "B",
): TcStandingRow[] {
  const inGroup = matches.filter((m) => m.stage === "group" && m.group === group);
  const rows = new Map<number, TcStandingRow>();
  for (const t of teams) {
    if (!inGroup.some((m) => m.teamA === t.no || m.teamB === t.no)) continue;
    rows.set(t.no, blankRow(t.no));
  }

  for (const m of inGroup) {
    if (m.status !== "done" || m.winner === null) continue;
    const a = rows.get(m.teamA);
    const b = rows.get(m.teamB);
    if (!a || !b) continue;
    a.played += 1;
    b.played += 1;
    a.scored += m.scoreA;
    a.conceded += m.scoreB;
    b.scored += m.scoreB;
    b.conceded += m.scoreA;
    if (m.winner === m.teamA) {
      a.wins += 1;
      a.points += 3;
      b.losses += 1;
    } else {
      b.wins += 1;
      b.points += 3;
      a.losses += 1;
    }
  }
  for (const row of rows.values()) row.diff = row.scored - row.conceded;

  const headToHead = (x: number, y: number): number => {
    const m = inGroup.find(
      (mm) =>
        mm.status === "done" &&
        ((mm.teamA === x && mm.teamB === y) || (mm.teamA === y && mm.teamB === x)),
    );
    if (!m || m.winner === null) return 0;
    if (m.winner === x) return -1;
    if (m.winner === y) return 1;
    return 0;
  };

  return Array.from(rows.values()).sort(
    (p, q) =>
      q.points - p.points ||
      headToHead(p.team, q.team) ||
      q.diff - p.diff ||
      q.scored - p.scored ||
      p.team - q.team,
  );
}

/**
 * Điền dần các nhánh knock-out khi đã có kết quả:
 * bán kết (khi xong vòng bảng) → chung kết (khi xong 2 bán kết).
 * Trận tranh hạng ba lấy đội xếp thứ 3 của 2 bảng.
 */
export function progressBracket(matches: TcMatch[], teams: TcTeam[]): TcMatch[] {
  if (teams.length < 4) return matches;
  const standingsA = computeStandings(teams, matches, "A");
  const standingsB = computeStandings(teams, matches, "B");
  if (standingsA.length < 3 || standingsB.length < 3) return matches;

  const groupMatches = matches.filter((m) => m.stage === "group");
  const groupDone =
    groupMatches.length > 0 && groupMatches.every((m) => m.status === "done");
  const a1 = standingsA[0]!.team;
  const a2 = standingsA[1]!.team;
  const a3 = standingsA[2]!.team;
  const b1 = standingsB[0]!.team;
  const b2 = standingsB[1]!.team;
  const b3 = standingsB[2]!.team;

  const out = matches.map((m) => {
    if (m.stage === "semi") {
      const want = m.id === "SF-1" ? [a1, b2] : [b1, a2];
      if (groupDone && (m.teamA === 0 || m.teamB === 0)) {
        return { ...m, teamA: want[0]!, teamB: want[1]! };
      }
      return m;
    }
    if (m.stage === "third") {
      if (groupDone && (m.teamA === 0 || m.teamB === 0)) {
        return { ...m, teamA: a3, teamB: b3 };
      }
      return m;
    }
    return m;
  });

  const semis = out.filter((m) => m.stage === "semi");
  const semisDone = semis.length === 2 && semis.every((m) => m.status === "done");
  const finalMatch = out.find((m) => m.stage === "final");
  if (finalMatch && semisDone && (finalMatch.teamA === 0 || finalMatch.teamB === 0)) {
    const winners = semis.map((m) => m.winner ?? 0);
    return out.map((m) =>
      m.stage === "final" ? { ...m, teamA: winners[0]!, teamB: winners[1]! } : m,
    );
  }
  return out;
}

/** Nội dung đang thi đấu theo đồng hồ trận (0..2). */
export function segmentIndexFromElapsed(elapsedMs: number): number {
  const idx = Math.floor(elapsedMs / SEGMENT_MS);
  return Math.max(0, Math.min(2, idx));
}

/** Thời gian còn lại của cả trận (ms), không âm. */
export function remainingMs(elapsedMs: number): number {
  return Math.max(0, MATCH_MS - elapsedMs);
}

/** Thời gian còn lại của nội dung đang thi đấu (10 phút/nội dung). */
export function segmentRemainingMs(elapsedMs: number): number {
  const within = elapsedMs % SEGMENT_MS;
  return Math.max(0, SEGMENT_MS - within);
}

/**
 * Đồng hồ của NỘI DUNG hiện tại, tối đa 10 phút.
 * Chạm 10 phút là tự dừng — trọng tài phải bấm "Bắt đầu" nội dung kế.
 */
export function segmentElapsedMs(
  live: { startedAt?: string | null; accumMs?: number; pausedAt?: string | null } | null,
  now: number,
): number {
  return Math.min(SEGMENT_MS, elapsedMsOf(live, now));
}

/** Đã hết 10 phút của nội dung hiện tại. */
export function isSegmentOver(
  live: { startedAt?: string | null; accumMs?: number; pausedAt?: string | null } | null,
  now: number,
): boolean {
  return elapsedMsOf(live, now) >= SEGMENT_MS;
}

/** Tổng thời gian thi đấu đã dùng = các nội dung đã xong + nội dung đang đá. */
export function totalElapsedMs(
  live:
    | {
        segIdx?: number;
        startedAt?: string | null;
        accumMs?: number;
        pausedAt?: string | null;
      }
    | null,
  now: number,
): number {
  if (!live) return 0;
  return Math.min(
    MATCH_MS,
    (live.segIdx ?? 0) * SEGMENT_MS + segmentElapsedMs(live, now),
  );
}

/**
 * Đồng hồ trận: cộng dồn thời gian đã chạy + phần đang chạy (nếu không tạm dừng).
 * Tạm dừng thì đứng yên, không trôi.
 */
export function elapsedMsOf(
  live: { startedAt?: string | null; accumMs?: number; pausedAt?: string | null } | null,
  now: number,
): number {
  if (!live) return 0;
  const base = live.accumMs ?? 0;
  if (live.pausedAt) return base;
  if (!live.startedAt) return base;
  return base + Math.max(0, now - new Date(live.startedAt).getTime());
}

/** Đồng hồ có đang chạy không. */
export function isLiveRunning(
  live: { startedAt?: string | null; pausedAt?: string | null } | null,
): boolean {
  return Boolean(live && live.startedAt && !live.pausedAt);
}

export function isTimeUp(elapsedMs: number): boolean {
  return elapsedMs >= MATCH_MS;
}

/** Điểm của từng nội dung, suy ra từ các ảnh chụp luỹ kế. */
export function segmentScores(match: TcMatch): Array<{ a: number; b: number }> {
  const out: Array<{ a: number; b: number }> = [];
  let pa = 0;
  let pb = 0;
  for (const snap of match.segments) {
    out.push({ a: snap.a - pa, b: snap.b - pb });
    pa = snap.a;
    pb = snap.b;
  }
  return out;
}

/** Cộng điểm cho 1 bên. `delta` âm để sửa nhầm. */
export function addPoints(match: TcMatch, side: "a" | "b", delta: number): TcMatch {
  const next: TcMatch = { ...match };
  if (side === "a") next.scoreA = Math.max(0, next.scoreA + delta);
  else next.scoreB = Math.max(0, next.scoreB + delta);
  return next;
}

/** Chốt nội dung hiện tại: lưu ảnh chụp điểm luỹ kế. */
export function finalizeSegment(match: TcMatch): TcMatch {
  return {
    ...match,
    segments: [...match.segments, { a: match.scoreA, b: match.scoreB }],
  };
}

/** Cộng điểm tie-break (5 điểm) cho 1 bên. */
export function addTiebreakPoint(
  match: TcMatch,
  side: "a" | "b",
  delta = 1,
): TcMatch {
  const tb = match.tb ?? { a: 0, b: 0 };
  const next = side === "a" ? { ...tb, a: tb.a + delta } : { ...tb, b: tb.b + delta };
  return {
    ...match,
    tb: { a: Math.max(0, next.a), b: Math.max(0, next.b) },
  };
}

/**
 * Kết thúc trận: xác định đội thắng. Hoà → cần tie-break, trả winner = null.
 * Ở chế độ tie-break: đội chạm `TIEBREAK_TARGET` trước (và hơn điểm) là thắng.
 */
export function finishMatch(match: TcMatch, tiebreak: boolean): TcMatch {
  if (tiebreak) {
    const tb = match.tb ?? { a: 0, b: 0 };
    if (tb.a >= TIEBREAK_TARGET && tb.a > tb.b) {
      return { ...match, status: "done", winner: match.teamA };
    }
    if (tb.b >= TIEBREAK_TARGET && tb.b > tb.a) {
      return { ...match, status: "done", winner: match.teamB };
    }
    return { ...match, status: "live", winner: null };
  }
  if (match.scoreA === match.scoreB) {
    return { ...match, status: "live", winner: null };
  }
  return {
    ...match,
    status: "done",
    winner: match.scoreA > match.scoreB ? match.teamA : match.teamB,
  };
}

export function isValidGender(v: string): v is TcPlayer["gender"] {
  return v === "M" || v === "F";
}

export function isValidLevel(v: string): v is TcLevel {
  return v === "A" || v === "B";
}

