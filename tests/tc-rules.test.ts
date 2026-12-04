import { describe, expect, it } from "vitest";
import {
  addPoints,
  assignPlayer,
  autoAssignAll,
  buildFixtures,
  computeStandings,
  drawNextTeam,
  elapsedMsOf,
  finalizeSegment,
  finishMatch,
  isDrawComplete,
  isLiveRunning,
  isSegmentOver,
  isTimeUp,
  levelQuota,
  openSlotsOf,
  progressBracket,
  remainingMs,
  roundRobinRounds,
  segmentElapsedMs,
  segmentIndexFromElapsed,
  segmentRemainingMs,
  segmentScores,
  totalElapsedMs,
} from "@/lib/tc/rules";
import type { TcMatch, TcPlayer, TcTeam } from "@/lib/tc/types";

function player(id: string, gender: "M" | "F", level: "A" | "B" = "B"): TcPlayer {
  return { id, name: id, gender, level, joinedAt: 0 };
}

const roster = [
  player("ma1", "M", "A"),
  player("ma2", "M", "A"),
  player("ma3", "M", "A"),
  player("mb1", "M", "B"),
  player("mb2", "M", "B"),
  player("mb3", "M", "B"),
  player("fa1", "F", "A"),
  player("fa2", "F", "A"),
  player("fa3", "F", "A"),
  player("fb1", "F", "B"),
  player("fb2", "F", "B"),
  player("fb3", "F", "B"),
];

describe("drawNextTeam", () => {
  it("mỗi đội đúng 1 Nam A + 1 Nam B + 1 Nữ A + 1 Nữ B", () => {
    const team = drawNextTeam(roster, new Set(), 2, 2, 42)!;
    expect(team).toHaveLength(4);
    expect(team.filter((id) => id.startsWith("ma"))).toHaveLength(1);
    expect(team.filter((id) => id.startsWith("mb"))).toHaveLength(1);
    expect(team.filter((id) => id.startsWith("fa"))).toHaveLength(1);
    expect(team.filter((id) => id.startsWith("fb"))).toHaveLength(1);
  });

  it("thiếu trình A thì bù bằng trình B, không thiếu slot", () => {
    const onlyB = [
      player("mb1", "M", "B"),
      player("mb2", "M", "B"),
      player("fb1", "F", "B"),
      player("fb2", "F", "B"),
    ];
    const team = drawNextTeam(onlyB, new Set(), 2, 2, 5)!;
    expect(team).toHaveLength(4);
  });

  it("cùng seed ra cùng kết quả", () => {
    expect(drawNextTeam(roster, new Set(), 2, 2, 7)).toEqual(
      drawNextTeam(roster, new Set(), 2, 2, 7),
    );
  });

  it("trả null khi thiếu người", () => {
    const few = [player("m1", "M"), player("f1", "F")];
    expect(drawNextTeam(few, new Set(), 2, 2, 1)).toBeNull();
  });

  it("không bốc lại người đã chia", () => {
    const first = drawNextTeam(roster, new Set(), 2, 2, 3)!;
    const second = drawNextTeam(roster, new Set(first), 2, 2, 3)!;
    expect(second.some((id) => first.includes(id))).toBe(false);
  });
});

describe("assignPlayer / autoAssignAll", () => {
  const players: TcPlayer[] = [
    player("ma1", "M", "A"),
    player("ma2", "M", "A"),
    player("mb1", "M", "B"),
    player("mb2", "M", "B"),
    player("fa1", "F", "A"),
    player("fa2", "F", "A"),
    player("fb1", "F", "B"),
    player("fb2", "F", "B"),
  ];
  const names: string[] = [];

  it("tự bốc xong 2 đội: mỗi đội đúng 1 Nam A + 1 Nam B + 1 Nữ A + 1 Nữ B", () => {
    const { teams } = autoAssignAll(players, [], 2, names, 99);
    expect(teams).toHaveLength(2);
    for (const t of teams) {
      const byId = new Map(players.map((p) => [p.id, p]));
      const slots = openSlotsOf(t, byId);
      expect(slots).toHaveLength(0);
      expect(t.members).toHaveLength(4);
    }
    const all = teams.flatMap((t) => t.members);
    expect(new Set(all).size).toBe(8);
  });

  it("ấn tên 2 lần vẫn chỉ 1 đội, không nhân bản", () => {
    const byId = new Map(players.map((p) => [p.id, p]));
    const first = assignPlayer(players[0]!, [], 2, names, byId, 7)!;
    const again = assignPlayer(players[0]!, first.teams, 2, names, byId, 7)!;
    expect(again.teams).toHaveLength(1);
    expect(again.teams[0]!.members).toHaveLength(1);
    expect(again.teamNo).toBe(first.teamNo);
  });

  it("isDrawComplete chỉ đúng khi đủ 4 slot mỗi đội", () => {
    const partial = assignPlayer(players[0]!, [], 2, names, new Map(players.map((p) => [p.id, p])), 3)!;
    expect(isDrawComplete(partial.teams, 2, players)).toBe(false);
    const done = autoAssignAll(players, [], 2, names, 5);
    expect(isDrawComplete(done.teams, 2, players)).toBe(true);
  });
});

describe("levelQuota", () => {
  it("2 slot → 1 A + 1 B", () => {
    expect(levelQuota(2)).toEqual({ a: 1, b: 1 });
  });
  it("3 slot → 2 A + 1 B, 4 slot → 2 + 2", () => {
    expect(levelQuota(3)).toEqual({ a: 2, b: 1 });
    expect(levelQuota(4)).toEqual({ a: 2, b: 2 });
  });
});

describe("roundRobinRounds", () => {
  it("4 đội → 3 vòng, mỗi vòng 2 trận, 6 cặp khác nhau", () => {
    const rounds = roundRobinRounds([1, 2, 3, 4]);
    expect(rounds).toHaveLength(3);
    expect(rounds.every((r) => r.length === 2)).toBe(true);
    const pairs = rounds.flat().map(([a, b]) => `${a}-${b}`);
    expect(new Set(pairs).size).toBe(6);
  });
});

const eightTeams: TcTeam[] = Array.from({ length: 8 }, (_, i) => ({
  no: i + 1,
  name: `Đội ${i + 1}`,
  members: ["a", "b", "c", "d"],
}));

describe("buildFixtures", () => {
  it("8 đội → 12 trận vòng bảng + 2 bán kết + hạng ba + chung kết", () => {
    const matches = buildFixtures(eightTeams);
    expect(matches.filter((m) => m.stage === "group")).toHaveLength(12);
    expect(matches.filter((m) => m.stage === "semi")).toHaveLength(2);
    expect(matches.some((m) => m.stage === "third")).toBe(true);
    expect(matches.some((m) => m.stage === "final")).toBe(true);
  });

  it("id không trùng", () => {
    const ids = buildFixtures(eightTeams).map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("computeStandings", () => {
  const teams: TcTeam[] = [1, 2, 3, 4].map((n) => ({
    no: n,
    name: `Đội ${n}`,
    members: ["x"],
  }));
  const base: TcMatch = {
    id: "G",
    stage: "group",
    group: "A",
    round: 1,
    teamA: 1,
    teamB: 2,
    scoreA: 0,
    scoreB: 0,
    tb: null,
    segments: [],
    status: "done",
    winner: null,
    note: null,
  };

  it("thắng 3 điểm, xếp theo điểm rồi hiệu số", () => {
    const matches: TcMatch[] = [
      { ...base, id: "G1", teamA: 1, teamB: 2, scoreA: 21, scoreB: 10, winner: 1 },
      { ...base, id: "G2", teamA: 3, teamB: 4, scoreA: 12, scoreB: 11, winner: 3 },
    ];
    const rows = computeStandings(teams, matches, "A");
    expect(rows.map((r) => r.team)).toEqual([1, 3, 4, 2]);
    expect(rows[0]!.points).toBe(3);
    expect(rows[1]!.points).toBe(3);
    expect(rows[3]!.points).toBe(0);
  });

  it("bỏ qua trận chưa đấu", () => {
    const rows = computeStandings(teams, [{ ...base, status: "pending" }], "A");
    expect(rows.every((r) => r.played === 0)).toBe(true);
  });
});

describe("progressBracket", () => {
  it("điền bán kết khi vòng bảng xong", () => {
    const matches = buildFixtures(eightTeams).map((m) =>
      m.stage === "group"
        ? { ...m, status: "done" as const, winner: m.teamA, scoreA: 10, scoreB: 5 }
        : m,
    );
    const out = progressBracket(matches, eightTeams);
    const sf1 = out.find((m) => m.id === "SF-1")!;
    expect(sf1.teamA).toBeGreaterThan(0);
    expect(sf1.teamB).toBeGreaterThan(0);
  });

  it("chưa xong vòng bảng thì để trống", () => {
    const out = progressBracket(buildFixtures(eightTeams), eightTeams);
    expect(out.find((m) => m.id === "SF-1")!.teamA).toBe(0);
  });
});

describe("đồng hồ tạm dừng", () => {
  const t0 = new Date("2026-01-01T00:00:00.000Z").getTime();

  it("đang chạy thì cộng dồn theo thời gian thực", () => {
    const live = { startedAt: new Date(t0).toISOString(), accumMs: 0, pausedAt: null };
    expect(elapsedMsOf(live, t0 + 5000)).toBe(5000);
  });

  it("tạm dừng thì đứng yên", () => {
    const live = {
      startedAt: null,
      accumMs: 12000,
      pausedAt: new Date(t0).toISOString(),
    };
    expect(elapsedMsOf(live, t0 + 60000)).toBe(12000);
    expect(isLiveRunning(live)).toBe(false);
  });

  it("tiếp tục thì cộng dồn từ mốc đã lưu", () => {
    const live = { startedAt: new Date(t0 + 60000).toISOString(), accumMs: 12000, pausedAt: null };
    expect(elapsedMsOf(live, t0 + 63000)).toBe(15000);
    expect(isLiveRunning(live)).toBe(true);
  });

  it("còn lại của nội dung đếm lùi trong từng 10 phút", () => {
    expect(segmentRemainingMs(0)).toBe(10 * 60 * 1000);
    expect(segmentRemainingMs(4 * 60 * 1000)).toBe(6 * 60 * 1000);
    expect(segmentRemainingMs(10 * 60 * 1000)).toBe(10 * 60 * 1000);
    expect(segmentRemainingMs(13 * 60 * 1000)).toBe(7 * 60 * 1000);
  });
});

describe("đồng hồ theo nội dung", () => {
  const t0 = new Date("2026-01-01T00:00:00.000Z").getTime();
  const live = (segIdx = 0) => ({
    segIdx,
    startedAt: new Date(t0).toISOString(),
    accumMs: 0,
    pausedAt: null,
  });

  it("chạm 10 phút là dừng, không vượt quá 10:00", () => {
    const l = live(0);
    expect(segmentElapsedMs(l, t0 + 25 * 60 * 1000)).toBe(10 * 60 * 1000);
    expect(isSegmentOver(l, t0 + 25 * 60 * 1000)).toBe(true);
    expect(isSegmentOver(l, t0 + 5 * 60 * 1000)).toBe(false);
  });

  it("tổng thời gian = nội dung đã xong × 10 phút + nội dung đang đá", () => {
    expect(totalElapsedMs(live(1), t0 + 3 * 60 * 1000)).toBe(13 * 60 * 1000);
    expect(totalElapsedMs(live(2), t0 + 12 * 60 * 1000)).toBe(30 * 60 * 1000);
  });
});

describe("thời gian trận", () => {
  it("chia 3 nội dung 10 phút", () => {
    expect(segmentIndexFromElapsed(0)).toBe(0);
    expect(segmentIndexFromElapsed(9 * 60 * 1000)).toBe(0);
    expect(segmentIndexFromElapsed(10 * 60 * 1000)).toBe(1);
    expect(segmentIndexFromElapsed(20 * 60 * 1000)).toBe(2);
    expect(segmentIndexFromElapsed(45 * 60 * 1000)).toBe(2);
  });

  it("hết giờ ở phút 30", () => {
    expect(isTimeUp(29 * 60 * 1000)).toBe(false);
    expect(isTimeUp(30 * 60 * 1000)).toBe(true);
    expect(remainingMs(25 * 60 * 1000)).toBe(5 * 60 * 1000);
    expect(remainingMs(40 * 60 * 1000)).toBe(0);
  });
});

describe("điểm số", () => {
  const base: TcMatch = {
    id: "M",
    stage: "group",
    group: "A",
    round: 1,
    teamA: 1,
    teamB: 2,
    scoreA: 0,
    scoreB: 0,
    tb: null,
    segments: [],
    status: "live",
    winner: null,
    note: null,
  };

  it("cộng dồn điểm, không âm", () => {
    let m = addPoints(base, "a", 3);
    m = addPoints(m, "b", 2);
    m = addPoints(m, "a", -10);
    expect(m.scoreA).toBe(0);
    expect(m.scoreB).toBe(2);
  });

  it("chốt nội dung lưu ảnh chụp luỹ kế → điểm từng nội dung đúng", () => {
    let m: TcMatch = { ...base, scoreA: 8, scoreB: 5 };
    m = finalizeSegment(m);
    m = { ...m, scoreA: 13, scoreB: 11 };
    m = finalizeSegment(m);
    expect(segmentScores(m)).toEqual([
      { a: 8, b: 5 },
      { a: 5, b: 6 },
    ]);
  });

  it("hoà thì chưa xác định winner", () => {
    const m = finishMatch({ ...base, scoreA: 10, scoreB: 10 }, false);
    expect(m.status).toBe("live");
    expect(m.winner).toBeNull();
  });

  it("hơn điểm thì xác định winner", () => {
    const m = finishMatch({ ...base, scoreA: 12, scoreB: 10 }, false);
    expect(m.status).toBe("done");
    expect(m.winner).toBe(1);
  });

  it("tie-break chạm 5 điểm trước là thắng", () => {
    const up = { ...base, tb: { a: 5, b: 3 } };
    expect(finishMatch(up, true).winner).toBe(1);
    const notYet = { ...base, tb: { a: 4, b: 3 } };
    expect(finishMatch(notYet, true).status).toBe("live");
  });
});

