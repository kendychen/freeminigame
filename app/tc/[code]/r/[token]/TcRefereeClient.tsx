"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Clock,
  Minus,
  Pause,
  Play,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { useTcEvent } from "@/hooks/useTcEvent";
import {
  isLiveRunning,
  isSegmentOver,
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
} from "@/lib/tc/types";
import { cn } from "@/lib/utils";

function mmss(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function TcRefereeClient({
  code,
  refereeToken,
  initial,
}: {
  code: string;
  refereeToken: string;
  initial: TcEventState;
}) {
  const { state, setState } = useTcEvent(code, initial);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/tc/${code}/act`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, refereeToken }),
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

  const live = state.live;
  const match = live?.matchId
    ? state.matches.find((m) => m.id === live.matchId) ?? null
    : null;
  const segIdx = Math.min(2, live?.segIdx ?? 0);
  const segLeft = Math.max(0, SEGMENT_MS - segmentElapsedMs(live, now));
  const segOver = isSegmentOver(live, now);
  const totalElapsed = totalElapsedMs(live, now);

  const nameOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of state.players ?? []) map.set(p.id, p.name);
    return map;
  }, [state.players]);
  const teamName = (no: number) =>
    state.teams.find((t) => t.no === no)?.name ?? `Đội ${no}`;

  return (
    <div className="space-y-4">
      <div>
        <Link
          href={`/tc/${code}`}
          className="mb-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-1 size-3" /> Bảng điều khiển chung
        </Link>
        <h1 className="text-2xl font-bold">Trọng tài · {state.title}</h1>
        <p className="text-sm text-muted-foreground">
          {state.team_count} đội · mỗi nội dung 10 phút · điểm cộng dồn
        </p>
      </div>
      {!match && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Chọn trận để bắt đầu</CardTitle>
            <CardDescription>
              {state.teams.length < state.team_count
                ? `Chưa bốc đủ đội (${state.teams.length}/${state.team_count}) — nhờ host bốc nốt.`
                : "Bấm Bắt đầu ở trận sắp đá."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {state.matches
              .filter((m) => m.status !== "done" && m.teamA > 0 && m.teamB > 0)
              .map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <span>
                    {m.group ? `Bảng ${m.group} · ` : ""}
                    {teamName(m.teamA)} vs {teamName(m.teamB)}
                  </span>
                  <Button
                    size="sm"
                    onClick={() => void act({ action: "start", matchId: m.id })}
                    disabled={busy}
                  >
                    <Play className="mr-1 size-4" /> Bắt đầu
                  </Button>
                </div>
              ))}
            {state.matches.filter((m) => m.status !== "done").length === 0 && (
              <p className="text-sm text-muted-foreground">
                Không còn trận nào chờ.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {match && (
        <Card className="border-primary/50">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
              <Clock className="size-5 text-primary" />
              {teamName(match.teamA)} vs {teamName(match.teamB)}
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs">
                {SEGMENT_LABELS[segIdx]} · {segIdx + 1}/3
              </span>
            </CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-2xl text-foreground">
                {mmss(segLeft)}
              </span>
              <span>tổng còn {mmss(Math.max(0, MATCH_MS - totalElapsed))}</span>
              {segOver ? (
                <span className="rounded bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                  HẾT 10 PHÚT — bấm Bắt đầu nội dung kế
                </span>
              ) : (
                !isLiveRunning(live) && (
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600">
                    ĐANG TẠM DỪNG
                  </span>
                )
              )}
              {live?.tiebreak && (
                <span className="rounded bg-amber-500/10 px-2 py-0.5 text-xs text-amber-600">
                  Tie-break tới {TIEBREAK_TARGET} điểm
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              {(["a", "b"] as const).map((side) => {
                const score = live?.tiebreak
                  ? match.tb?.[side] ?? 0
                  : side === "a"
                    ? match.scoreA
                    : match.scoreB;
                return (
                  <div key={side} className="text-center">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      {teamName(side === "a" ? match.teamA : match.teamB)}
                    </div>
                    <div className="text-4xl font-black tabular-nums sm:text-5xl">
                      {score}
                    </div>
                    <div className="mt-1 flex items-center justify-center gap-1">
                      <Button
                        size="sm"
                        className="h-10 px-3 text-sm"
                        onClick={() => void act({ action: "score", side, delta: 1 })}
                        disabled={busy || match.status === "done"}
                      >
                        <Plus className="size-4" />1
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 px-3 text-sm"
                        onClick={() => void act({ action: "score", side, delta: -1 })}
                        disabled={busy || match.status === "done"}
                      >
                        <Minus className="size-4" />1
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              {segmentScores(match).map((s, i) => (
                <span key={i} className={cn("rounded border px-2 py-1")}>
                  {SEGMENT_LABELS[i]}: {s.a}–{s.b}
                </span>
              ))}
              {match.note && (
                <span className="rounded bg-amber-500/10 px-2 py-1 text-amber-600">
                  {match.note}
                </span>
              )}
            </div>
            {match.status !== "done" && (
              <div className="flex flex-wrap gap-2">
                {segIdx < 2 ? (
                  <Button
                    onClick={() => void act({ action: "next-segment" })}
                    disabled={busy}
                  >
                    <Play className="mr-1 size-4" /> Bắt đầu{" "}
                    {SEGMENT_LABELS[segIdx + 1]}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => void act({ action: "next-segment" })}
                    disabled={busy}
                  >
                    <Check className="mr-1 size-4" /> Chốt nội dung cuối
                  </Button>
                )}
                <Button
                  variant={isLiveRunning(live) ? "default" : "outline"}
                  onClick={() =>
                    void act({ action: isLiveRunning(live) ? "pause" : "resume" })
                  }
                  disabled={busy || segOver}
                >
                  {isLiveRunning(live) ? (
                    <>
                      <Pause className="mr-1 size-4" /> Tạm dừng
                    </>
                  ) : (
                    <>
                      <Play className="mr-1 size-4" /> Tiếp tục
                    </>
                  )}
                </Button>
                <Button
                  onClick={() => void act({ action: "finish" })}
                  disabled={busy}
                >
                  Kết thúc trận
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void act({ action: "tiebreak" })}
                  disabled={busy || Boolean(live?.tiebreak)}
                >
                  Tie-break Nam Nữ
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void act({ action: "forfeit", side: "a" })}
                  disabled={busy}
                >
                  {teamName(match.teamA)} thiếu VĐV (+5)
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void act({ action: "forfeit", side: "b" })}
                  disabled={busy}
                >
                  {teamName(match.teamB)} thiếu VĐV (+5)
                </Button>
              </div>
            )}
            {match.status === "done" && (
              <p className="rounded border bg-secondary/30 p-3 text-sm">
                Trận đã kết thúc: {teamName(match.teamA)} {match.scoreA}–
                {match.scoreB} {teamName(match.teamB)} · thắng{" "}
                {match.winner ? teamName(match.winner) : "—"}
              </p>
            )}
          </CardContent>
        </Card>
      )}

    </div>
  );
}
