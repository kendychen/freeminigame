"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, Copy, Dices, Link2, Minus, Pause, Pencil, Play, Plus, RotateCcw, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { useTcEvent } from "@/hooks/useTcEvent";
import {
  computeStandings,
  isLiveRunning,
  isSegmentOver,
  levelQuota,
  segmentElapsedMs,
  segmentScores,
  totalElapsedMs,
} from "@/lib/tc/rules";
import {
  MATCH_MS,
  SEGMENT_LABELS,
  SEGMENT_MS,
  TIEBREAK_TARGET,
  type TcEventState,
  type TcMatch,
  type TcTeam,
} from "@/lib/tc/types";
import { cn } from "@/lib/utils";

function mmss(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

type Tab = "players" | "teams" | "matches" | "standings";

export function TcClient({
  code,
  initial,
  hostTokenFromUrl,
}: {
  code: string;
  initial: TcEventState;
  hostTokenFromUrl: string | null;
}) {
  const [hostToken, setHostToken] = useState<string | null>(hostTokenFromUrl);
  const { state, setState } = useTcEvent(code, initial, hostToken);
  const [tab, setTab] = useState<Tab>(() => {
    if (initial.status === "lobby") return "players";
    if (initial.live?.matchId) return "matches";
    return initial.status === "drawn" ? "teams" : "matches";
  });
  const [joinName, setJoinName] = useState("");
  const [joinGender, setJoinGender] = useState<"M" | "F">("M");
  const [joinLevel, setJoinLevel] = useState<"A" | "B">("B");
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [scoreEditId, setScoreEditId] = useState<string | null>(null);
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");
  const [groupTab, setGroupTab] = useState<"A" | "B" | "ko">("A");
  const [segA, setSegA] = useState<string[]>(["", "", ""]);
  const [segB, setSegB] = useState<string[]>(["", "", ""]);

  useEffect(() => {
    if (hostTokenFromUrl) {
      localStorage.setItem(`tc-host-${code}`, hostTokenFromUrl);
      setHostToken(hostTokenFromUrl);
      return;
    }
    const saved = localStorage.getItem(`tc-host-${code}`);
    if (saved) setHostToken(saved);
  }, [code, hostTokenFromUrl]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const isHost = Boolean(hostToken);
  const nameOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of state.players ?? []) map.set(p.id, p.name);
    return map;
  }, [state.players]);

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/tc/${code}/act`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, hostToken }),
      });
      const json = (await res.json()) as TcEventState & { error?: string };
      if (!res.ok) {
        toast({
          title: "Không thực hiện được",
          description: json.error ?? "Lỗi không xác định",
          variant: "destructive",
        });
        return null;
      }
      setState(json);
      return json;
    } finally {
      setBusy(false);
    }
  };

  // Nhiều trận có thể chạy song song → đếm số trận đang có đồng hồ.
  const runningMatches = state.matches.filter(
    (m) => m.live && m.status !== "done",
  ).length;

  const saveName = async () => {
    if (!editId) return;
    const ok = await act({
      action: "rename-player",
      playerId: editId,
      name: editName,
    });
    if (ok) {
      setEditId(null);
      setEditName("");
    }
  };

  const saveScore = async (matchId: string) => {
    // Nhập đủ 3 đôi → gửi segments (tổng tự tính). Thiếu thì gửi tổng.
    const filled =
      segA.every((v) => v.trim() !== "") && segB.every((v) => v.trim() !== "");
    if (filled) {
      const ok = await act({
        action: "set-score",
        matchId,
        segments: segA.map((v, i) => ({
          a: Number(v),
          b: Number(segB[i]),
        })),
      });
      if (ok) resetScoreEdit();
      return;
    }
    const a = Number(scoreA);
    const b = Number(scoreB);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    const ok = await act({
      action: "set-score",
      matchId,
      scoreA: a,
      scoreB: b,
    });
    if (ok) resetScoreEdit();
  };

  const resetScoreEdit = () => {
    setScoreEditId(null);
    setScoreA("");
    setScoreB("");
    setSegA(["", "", ""]);
    setSegB(["", "", ""]);
  };

  const quotaM = levelQuota(state.male_per_team);
  const quotaF = levelQuota(state.female_per_team);
  const countLevel = (g: "M" | "F", l: "A" | "B") =>
    (state.players ?? []).filter((p) => p.gender === g && p.level === l).length;
  const needSlots = [
    { label: "Nam A", need: state.team_count * quotaM.a, have: countLevel("M", "A") },
    { label: "Nam B", need: state.team_count * quotaM.b, have: countLevel("M", "B") },
    { label: "Nữ A", need: state.team_count * quotaF.a, have: countLevel("F", "A") },
    { label: "Nữ B", need: state.team_count * quotaF.b, have: countLevel("F", "B") },
  ];
  const missing = needSlots.filter((s) => s.have < s.need);
  const missingHint = missing.length
    ? `Thiếu ${missing.map((s) => `${s.need - s.have} ${s.label}`).join(", ")}.`
    : "";

  const teamName = (no: number) =>
    state.teams.find((t) => t.no === no)?.name ?? `Team ${no}`;

  // Bốc bảng: mỗi đội 1 link riêng, chỉ sinh lịch đấu khi tất cả đã bốc.
  const drawnCount = state.teams.filter((t) => t.group).length;
  const groupCount = (g: "A" | "B") =>
    state.teams.filter((t) => t.group === g).length;
  const anyMatchStarted = state.matches.some((m) => m.status !== "pending");

  const teamByPlayer = useMemo(() => {
    const map = new Map<string, TcTeam>();
    for (const t of state.teams) for (const id of t.members) map.set(id, t);
    return map;
  }, [state.teams]);

  // Host: sinh token cho VĐV của giải cũ (chưa có link riêng).
  useEffect(() => {
    if (!isHost) return;
    if (state.status !== "lobby" && state.status !== "drawn") return;
    if ((state.players ?? []).every((p) => p.token)) return;
    void act({ action: "ensure-tokens" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, state.status, state.players]);

  const playerLink = (token?: string) =>
    token && typeof window !== "undefined"
      ? `${window.location.origin}/tc/${code}/p/${token}`
      : "";

  const allLinks = () =>
    (state.players ?? [])
      .filter((p) => p.token)
      .map((p) => `${p.name}: ${playerLink(p.token)}`)
      .join("\n");

  const copyText = async (text: string, label: string) => {
    if (!text) {
      toast({ title: "Chưa có link", description: "Thử tải lại trang", variant: "destructive" });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Đã copy", description: label });
    } catch {
      toast({ title: "Không copy được", variant: "destructive" });
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tc/${code}`);
      toast({ title: "Đã copy link", description: code });
    } catch {
      toast({ title: "Không copy được", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/tc"
            className="mb-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="mr-1 size-3" /> Thể lệ Team Challenge
          </Link>
          <h1 className="text-2xl font-bold">{state.title}</h1>
          <p className="text-sm text-muted-foreground">
            {state.team_count} đội · {state.male_per_team} Nam +{" "}
            {state.female_per_team} Nữ/đội · 3 nội dung × 10 phút
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border px-3 py-1 text-xs font-medium uppercase tracking-wide">
            {state.status}
          </span>
          <Button variant="outline" size="sm" onClick={() => void copyLink()}>
            <Copy className="mr-1 size-4" /> Link
          </Button>
          {isHost && state.referee_token && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void copyText(
                  `${window.location.origin}/tc/${code}/r/${state.referee_token}`,
                  "Link trọng tài",
                )
              }
            >
              <Copy className="mr-1 size-4" /> Trọng tài
            </Button>
          )}
        </div>
      </div>

      <div className="sticky top-0 z-20 -mx-4 flex gap-1 overflow-x-auto border-b bg-background/95 px-4 py-2 backdrop-blur">
        {[
          {
            key: "players" as Tab,
            label: "VĐV",
            badge: `${teamByPlayer.size}/${(state.players ?? []).length}`,
          },
          {
            key: "teams" as Tab,
            label: "Đội hình",
            badge: `${state.teams.length}/${state.team_count}`,
          },
          {
            key: "matches" as Tab,
            label: "Trận đấu",
            badge: runningMatches
              ? `${runningMatches} live`
              : state.matches.length
                ? `${state.matches.filter((m) => m.status === "done").length}/${state.matches.length}`
                : "",
          },
          { key: "standings" as Tab, label: "BXH", badge: "" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors",
              tab === t.key
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary",
            )}
          >
            {t.label}
            {t.badge && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                  tab === t.key ? "bg-primary-foreground/20" : "bg-secondary",
                )}
              >
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>
      {tab === "players" && state.status === "lobby" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="size-5 text-primary" /> Danh sách VĐV (
              {state.players?.length ?? 0})
            </CardTitle>
            <CardDescription>
              Mỗi đội: {quotaM.a} Nam A + {quotaM.b} Nam B + {quotaF.a} Nữ A +{" "}
              {quotaF.b} Nữ B.
            </CardDescription>
            <div className="flex flex-wrap gap-2 pt-2 text-xs">
              <span className="rounded border px-2 py-1">
                Nam A: {countLevel("M", "A")}/{state.team_count * quotaM.a}
              </span>
              <span className="rounded border px-2 py-1">
                Nam B: {countLevel("M", "B")}/{state.team_count * quotaM.b}
              </span>
              <span className="rounded border px-2 py-1">
                Nữ A: {countLevel("F", "A")}/{state.team_count * quotaF.a}
              </span>
              <span className="rounded border px-2 py-1">
                Nữ B: {countLevel("F", "B")}/{state.team_count * quotaF.b}
              </span>
            </div>
            {missingHint && (
              <div className="mt-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <strong>Chưa đủ VĐV để bốc đủ {state.team_count} đội.</strong>{" "}
                {missingHint}
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!joinName.trim()) return;
                const ok = await act({
                  action: "join",
                  name: joinName.trim(),
                  gender: joinGender,
                  level: joinLevel,
                });
                if (ok) setJoinName("");
              }}
            >
              <div className="min-w-[180px] flex-1 space-y-1">
                <Label htmlFor="tc-name">Tên VĐV</Label>
                <Input
                  id="tc-name"
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  maxLength={40}
                />
              </div>
              <div className="space-y-1">
                <Label>Giới tính</Label>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={joinGender === "M" ? "default" : "outline"}
                    onClick={() => setJoinGender("M")}
                  >
                    Nam
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={joinGender === "F" ? "default" : "outline"}
                    onClick={() => setJoinGender("F")}
                  >
                    Nữ
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Trình</Label>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={joinLevel === "A" ? "default" : "outline"}
                    onClick={() => setJoinLevel("A")}
                  >
                    A
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={joinLevel === "B" ? "default" : "outline"}
                    onClick={() => setJoinLevel("B")}
                  >
                    B
                  </Button>
                </div>
              </div>
              <Button type="submit" disabled={busy || !joinName.trim()}>
                <Plus className="mr-1 size-4" /> Thêm
              </Button>
            </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-semibold">
          Mỗi người bốc bằng link riêng do host gửi
        </span>
              <span className="text-muted-foreground">
                {teamByPlayer.size}/{(state.players ?? []).length} VĐV đã có đội
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(state.players ?? []).map((p) => {
                const team = teamByPlayer.get(p.id);
                return (
                  <div
                    key={p.id}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm",
                      team && "border-primary/40 bg-primary/5",
                    )}
                  >
                    {editId === p.id ? (
                      <div className="space-y-1">
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          maxLength={40}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveName();
                            if (e.key === "Escape") setEditId(null);
                          }}
                        />
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            onClick={() => void saveName()}
                            disabled={busy || !editName.trim()}
                          >
                            <Check className="size-3" /> Lưu
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditId(null)}
                          >
                            Huỷ
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {p.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {p.gender === "M" ? "Nam" : "Nữ"} · trình {p.level}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-semibold",
                              team
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-muted-foreground",
                            )}
                          >
                            {team ? team.name : "chưa bốc"}
                          </span>
                          {isHost && (
                            <button
                              type="button"
                              aria-label={`Sửa tên ${p.name}`}
                              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                              onClick={() => {
                                setEditId(p.id);
                                setEditName(p.name);
                              }}
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
              {(state.players ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Chưa có ai. Share link cho mọi người vào tự thêm tên.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {(tab === "players" || tab === "teams") &&
        isHost &&
        (state.players ?? []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="size-5 text-primary" /> Link riêng từng VĐV
            </CardTitle>
            <CardDescription>
              Gửi đúng link cho đúng người. Mở link chỉ bốc được cho chính họ —
              không ấn được tên người khác.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void copyText(allLinks(), "Toàn bộ link")}
            >
              <Copy className="mr-1 size-4" /> Copy tất cả link
            </Button>
            <div className="grid gap-1 sm:grid-cols-2">
              {(state.players ?? []).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-xs"
                >
                  <span className="min-w-0 truncate">
                    {p.name}{" "}
                    <span className="text-muted-foreground">
                      ({p.gender === "M" ? "Nam" : "Nữ"} · {p.level})
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="shrink-0"
                    onClick={() => void copyText(playerLink(p.token), p.name)}
                  >
                    <Copy className="mr-1 size-3" /> Link
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {tab === "teams" && isHost && state.status === "lobby" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Dices className="size-5 text-primary" /> Dành cho host
            </CardTitle>
            <CardDescription>
              Người chơi tự ấn tên mình ở trên để bốc đội. Nút dưới để bốc hộ
              những ai chưa ấn (hoặc quên), vẫn đảm bảo mỗi đội 1 Nam A + 1 Nam B
              + 1 Nữ A + 1 Nữ B.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              onClick={() => void act({ action: "auto-fill" })}
              disabled={
                busy || teamByPlayer.size >= (state.players ?? []).length
              }
              size="lg"
            >
              <Dices className="mr-2 size-4" />
              Bốc nốt phần còn lại
            </Button>
            {state.teams.length > 0 && (
              <Button
                variant="outline"
                onClick={() => void act({ action: "reset" })}
                disabled={busy}
              >
                <RotateCcw className="mr-1 size-4" /> Quay lại từ đầu
              </Button>
            )}
          </CardContent>
        </Card>
      )}
      {tab === "teams" && state.teams.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              Đội hình ({state.teams.length}/{state.team_count})
            </CardTitle>
            <CardDescription>
              Quay ngẫu nhiên, mỗi đội đúng {state.male_per_team} Nam +{" "}
              {state.female_per_team} Nữ.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="rounded-lg border bg-secondary/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-semibold">Bốc bảng A/B: </span>
                  {drawnCount}/{state.teams.length} đội đã bốc
                  <span className="ml-2 text-muted-foreground">
                    Bảng A {groupCount("A")} · Bảng B {groupCount("B")}
                  </span>
                </div>
                {isHost && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => void act({ action: "team-draw-all" })}
                      disabled={busy || drawnCount >= state.teams.length}
                    >
                      <Dices className="mr-1 size-3" /> Bốc hộ nốt{" "}
                      {state.teams.length - drawnCount} đội
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void copyText(
                          state.teams
                            .filter((t) => t.token)
                            .map(
                              (t) =>
                                `${t.name}: ${window.location.origin}/tc/${code}/t/${t.token}`,
                            )
                            .join("\n"),
                          "Toàn bộ link bốc bảng",
                        )
                      }
                    >
                      <Copy className="mr-1 size-3" /> Copy link bốc bảng
                    </Button>
                    {drawnCount > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void act({ action: "reset-groups" })}
                        disabled={busy || anyMatchStarted}
                      >
                        <RotateCcw className="mr-1 size-3" /> Bốc lại bảng
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Mỗi đội có 1 link riêng — đại diện đội mở link, bấm 1 lần là bốc
                được vào Bảng A hoặc B. Host cũng bốc hộ được. Bốc xong{" "}
                <strong>tất cả</strong> đội mới sinh lịch đấu.
              </p>
              {drawnCount > 0 && drawnCount < state.teams.length && (
                <p className="mt-1 text-xs font-medium text-amber-600">
                  Còn {state.teams.length - drawnCount} đội chưa bốc — lịch đấu
                  chưa được sinh.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {state.teams.map((t) => (
                <div
                  key={t.no}
                  className={cn(
                    "rounded-lg border p-3",
                    t.group && "border-primary/40 bg-primary/5",
                  )}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs">
                      {t.no}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{t.name}</span>
                    <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[11px]">
                      {t.group ? `Bảng ${t.group}` : "chưa bảng"}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
                    {t.members.map((id) => (
                      <li key={id}>· {nameOf.get(id) ?? "?"}</li>
                    ))}
                  </ul>
                  {(isHost || !t.group) && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {isHost && t.token && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            void copyText(
                              `${window.location.origin}/tc/${code}/t/${t.token}`,
                              `Link bốc bảng · ${t.name}`,
                            )
                          }
                        >
                          <Copy className="mr-1 size-3" /> Link bốc bảng
                        </Button>
                      )}
                      {isHost && !t.group && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            void act({ action: "team-draw-one", teamNo: t.no })
                          }
                          disabled={busy}
                        >
                          <Dices className="mr-1 size-3" /> Bốc hộ
                        </Button>
                      )}
                      {!isHost && !t.group && (
                        <span className="text-[11px] text-muted-foreground">
                          chờ đại diện đội bốc
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {tab === "matches" &&
        state.matches.length === 0 &&
        state.teams.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Dices className="size-5 text-primary" /> Chưa có lịch đấu
              </CardTitle>
              <CardDescription>
                Lịch đấu chỉ được sinh sau khi <strong>tất cả</strong> đội bốc
                xong bảng A/B ({drawnCount}/{state.teams.length} đội đã bốc).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {(["A", "B"] as const).map((g) => (
                  <div key={g} className="rounded-lg border p-3">
                    <div className="text-sm font-semibold">Bảng {g}</div>
                    <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                      {state.teams
                        .filter((t) => t.group === g)
                        .sort((a, b) => a.no - b.no)
                        .map((t) => (
                          <li key={t.no}>· {t.name}</li>
                        ))}
                      {groupCount(g) === 0 && <li>chưa có đội</li>}
                    </ul>
                  </div>
                ))}
              </div>
              {isHost && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => void act({ action: "team-draw-all" })}
                    disabled={busy || drawnCount >= state.teams.length}
                  >
                    <Dices className="mr-1 size-3" /> Bốc hộ nốt{" "}
                    {state.teams.length - drawnCount} đội
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setTab("teams")}
                  >
                    <Users className="mr-1 size-3" /> Gửi link bốc bảng
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

      {tab === "matches" && state.matches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="size-5 text-primary" /> Lịch đấu
            </CardTitle>
            <CardDescription>
              30 phút/trận · 3 nội dung × 10 phút · điểm cộng dồn cả trận
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-1">
              {(
                [
                  ["A", "Bảng A"],
                  ["B", "Bảng B"],
                  ["ko", "Loại trực tiếp"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setGroupTab(key)}
                  className={cn(
                    "min-h-9 rounded-full px-3 text-xs font-semibold transition-colors",
                    groupTab === key
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {(
              [
                ["group", "Vòng bảng"],
                ["semi", "Bán kết (Series A)"],
                ["third", "Tranh hạng ba (Series B)"],
                ["final", "Chung kết"],
              ] as const
            ).map(([stage, label]) => {
              const list = state.matches.filter((m) =>
                stage === "group"
                  ? groupTab !== "ko" && m.group === groupTab
                  : groupTab === "ko" && m.stage === stage,
              );
              if (list.length === 0) return null;
              return (
                <div key={stage} className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {label}
                  </div>
                  {list.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                    >
                      <span className="flex items-center gap-2">
                        {m.group && stage === "group" && (
                          <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                            Bảng {m.group}
                          </span>
                        )}
                        <span className={m.winner === m.teamA ? "font-bold" : ""}>
                          {m.teamA === 0 ? "Chờ kết quả" : teamName(m.teamA)}
                        </span>
                        <span
                          className={cn(
                            "rounded-md px-2 py-0.5 font-mono text-base font-bold tabular-nums",
                            m.status === "live"
                              ? "bg-primary/15 text-primary"
                              : m.status === "done"
                                ? "bg-secondary"
                                : "bg-secondary text-muted-foreground",
                          )}
                        >
                          {m.scoreA} – {m.scoreB}
                        </span>
                        <span className={m.winner === m.teamB ? "font-bold" : ""}>
                          {m.teamB === 0 ? "Chờ kết quả" : teamName(m.teamB)}
                        </span>
                        {m.note && (
                          <span className="text-xs text-amber-600">{m.note}</span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        {m.live && m.status !== "done" && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs">
                            {SEGMENT_LABELS[Math.min(2, m.live.segIdx ?? 0)]} ·{" "}
                            {mmss(
                              Math.max(
                                0,
                                SEGMENT_MS - segmentElapsedMs(m.live, now),
                              ),
                            )}
                          </span>
                        )}
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {m.status === "live"
                            ? "đang live"
                            : m.status === "done"
                              ? "kết thúc"
                              : "chờ đấu"}
                        </span>
                        {isHost && m.teamA > 0 && m.teamB > 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setScoreEditId(m.id);
                              setScoreA(String(m.scoreA));
                              setScoreB(String(m.scoreB));
                              const segs = segmentScores(m);
                              setSegA([0, 1, 2].map((i) => (segs[i] ? String(segs[i]!.a) : "")));
                              setSegB([0, 1, 2].map((i) => (segs[i] ? String(segs[i]!.b) : "")));
                            }}
                          >
                            Nhập điểm
                          </Button>
                        )}
                        {m.teamA > 0 && m.teamB > 0 && (
                          <Link
                            href={`/tc/${code}/m/${m.id}${hostToken ? `?host=${hostToken}` : ""}`}
                            className="inline-flex h-8 items-center rounded-md border px-2 text-xs font-semibold hover:bg-accent"
                          >
                            Mở tỷ số
                          </Link>
                        )}
                        {isHost && state.referee_token && m.teamA > 0 && m.teamB > 0 && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void copyText(
                                `${window.location.origin}/tc/${code}/m/${m.id}?k=${state.referee_token}`,
                                `Link trọng tài · ${m.id}`,
                              )
                            }
                          >
                            <Copy className="mr-1 size-3" /> TT
                          </Button>
                        )}
                      </span>
                      {segmentScores(m).length > 0 && (
                        <div className="w-full text-xs text-muted-foreground">
                          {segmentScores(m)
                            .map((s, i) => `${SEGMENT_LABELS[i]} ${s.a}–${s.b}`)
                            .join(" · ")}
                        </div>
                      )}
                      {scoreEditId === m.id && (
                        <div className="flex w-full flex-wrap items-center gap-2 border-t pt-2">
                          <span className="text-xs font-semibold">
                            {teamName(m.teamA)}
                          </span>
                          <Input
                            className="h-9 w-16 text-center"
                            inputMode="numeric"
                            value={scoreA}
                            onChange={(e) => setScoreA(e.target.value)}
                            aria-label={`Điểm ${teamName(m.teamA)}`}
                          />
                          <span className="text-sm text-muted-foreground">–</span>
                          <Input
                            className="h-9 w-16 text-center"
                            inputMode="numeric"
                            value={scoreB}
                            onChange={(e) => setScoreB(e.target.value)}
                            aria-label={`Điểm ${teamName(m.teamB)}`}
                          />
                          <span className="text-xs font-semibold">
                            {teamName(m.teamB)}
                          </span>
                          <Button
                            size="sm"
                            onClick={() => void saveScore(m.id)}
                            disabled={busy}
                          >
                            <Check className="size-3" /> Lưu
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={resetScoreEdit}
                          >
                            Huỷ
                          </Button>
                          <span className="text-xs text-muted-foreground">
                            Nhập tay — dừng đồng hồ trận này
                          </span>
                          <div className="w-full space-y-1 rounded-md bg-secondary/40 p-2">
                            <div className="text-xs text-muted-foreground">
                              Tỷ số từng đôi (nhập đủ 3 dòng thì tổng tự
                              cộng)
                            </div>
                            {SEGMENT_LABELS.map((label, i) => (
                              <div
                                key={label}
                                className="flex items-center gap-2 text-xs"
                              >
                                <span className="w-20 shrink-0">{label}</span>
                                <Input
                                  className="h-8 w-14 text-center"
                                  inputMode="numeric"
                                  value={segA[i] ?? ""}
                                  onChange={(e) =>
                                    setSegA((prev) =>
                                      prev.map((v, j) =>
                                        j === i ? e.target.value : v,
                                      ),
                                    )
                                  }
                                  aria-label={`${label} đội trái`}
                                />
                                <span>–</span>
                                <Input
                                  className="h-8 w-14 text-center"
                                  inputMode="numeric"
                                  value={segB[i] ?? ""}
                                  onChange={(e) =>
                                    setSegB((prev) =>
                                      prev.map((v, j) =>
                                        j === i ? e.target.value : v,
                                      ),
                                    )
                                  }
                                  aria-label={`${label} đội phải`}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {tab === "standings" &&
        state.teams.length >= 4 &&
        (["A", "B"] as const).map((g) => {
          const rows = computeStandings(state.teams, state.matches, g);
          if (rows.length === 0) return null;
          return (
            <Card key={g}>
              <CardHeader>
                <CardTitle className="text-base">Bảng {g}</CardTitle>
                <CardDescription>
                  Thắng 3 điểm · xếp theo điểm → đối đầu → hiệu số → tổng điểm
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-muted-foreground">
                      <th className="py-1">Đội</th>
                      <th className="py-1 text-center">Trận</th>
                      <th className="py-1 text-center">T–B</th>
                      <th className="py-1 text-center">Điểm</th>
                      <th className="py-1 text-center">HS</th>
                      <th className="py-1 text-center">Tổng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.team} className="border-t">
                        <td className="py-1.5">{teamName(r.team)}</td>
                        <td className="py-1.5 text-center">{r.played}</td>
                        <td className="py-1.5 text-center">
                          {r.wins}–{r.losses}
                        </td>
                        <td className="py-1.5 text-center font-semibold">{r.points}</td>
                        <td className="py-1.5 text-center">
                          {r.diff > 0 ? `+${r.diff}` : r.diff}
                        </td>
                        <td className="py-1.5 text-center">{r.scored}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          );
        })}



    </div>
  );
}
