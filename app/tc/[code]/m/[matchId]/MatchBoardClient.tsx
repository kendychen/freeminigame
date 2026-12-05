"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, Minus, Pause, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

function mmss(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function MatchBoardClient({
  code,
  matchId,
  initial,
  hostTokenFromUrl,
  refereeTokenFromUrl,
}: {
  code: string;
  matchId: string;
  initial: TcEventState;
  hostTokenFromUrl: string | null;
  refereeTokenFromUrl: string | null;
}) {
  const [hostToken, setHostToken] = useState<string | null>(hostTokenFromUrl);
  const { state, setState } = useTcEvent(code, initial, hostTokenFromUrl);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [manualA, setManualA] = useState("");
  const [manualB, setManualB] = useState("");
  const [isFs, setIsFs] = useState(false);
  // iPhone/Safari không cho requestFullscreen() → dùng overlay CSS thay thế.
  const [pseudoFs, setPseudoFs] = useState(false);
  const fsActive = isFs || pseudoFs;

  useEffect(() => {
    const onChange = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const request = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignore */
      }
      setPseudoFs(false);
      return;
    }
    if (pseudoFs) {
      setPseudoFs(false);
      return;
    }

    if (request) {
      try {
        await request();
        return; // trình duyệt đã vào fullscreen thật
      } catch {
        /* rơi xuống chế độ dự phòng */
      }
    }
    setPseudoFs(true);
    toast({
      title: "Toàn màn hình (chế độ dự phòng)",
      description: "Trình duyệt này không cho phép fullscreen thật — đã phóng to bảng điểm.",
    });
  };

  useEffect(() => {
    if (hostTokenFromUrl) return;
    const saved = localStorage.getItem(`tc-host-${code}`);
    if (saved) setHostToken(saved);
  }, [code, hostTokenFromUrl]);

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
        body: JSON.stringify({
          ...body,
          matchId,
          hostToken,
          refereeToken: refereeTokenFromUrl ?? undefined,
        }),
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

  const saveManual = async () => {
    const a = Number(manualA);
    const b = Number(manualB);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    const ok = await act({ action: "set-score", scoreA: a, scoreB: b });
    if (ok) {
      setManualA("");
      setManualB("");
    }
  };

  const match = state.matches.find((m) => m.id === matchId) ?? null;
  const live = match?.live ?? null;
  const segIdx = Math.min(2, live?.segIdx ?? 0);
  const segLeft = Math.max(0, SEGMENT_MS - segmentElapsedMs(live, now));
  const segOver = isSegmentOver(live, now);
  const totalElapsed = totalElapsedMs(live, now);
  const canControl = Boolean(hostToken || refereeTokenFromUrl);

  const nameOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of state.players ?? []) map.set(p.id, p.name);
    return map;
  }, [state.players]);
  const teamName = (no: number) =>
    state.teams.find((t) => t.no === no)?.name ?? `Team ${no}`;

  if (!match) {
    return (
      <p className="text-sm text-muted-foreground">Không tìm thấy trận này.</p>
    );
  }

  return (
    <div
      className={
        fsActive
          ? "fixed inset-0 z-50 space-y-4 overflow-auto bg-background p-4"
          : "space-y-4"
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          {!fsActive && (
            <Link
              href={hostToken ? `/tc/${code}?host=${hostToken}` : `/tc/${code}`}
              className="mb-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="mr-1 size-3" /> Trang giải
            </Link>
          )}
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {state.title} · {match.id}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void toggleFullscreen()}>
          {fsActive ? "Thoát toàn màn hình" : "⛶ Toàn màn hình"}
        </Button>
      </div>

      <Card className="border-primary/50">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
            <Clock className="size-5 text-primary" />
            {teamName(match.teamA)} vs {teamName(match.teamB)}
          </CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-3xl text-foreground">{mmss(segLeft)}</span>
            <span className="text-sm">
              {SEGMENT_LABELS[segIdx]} · nội dung {segIdx + 1}/3 · tổng còn{" "}
              {mmss(Math.max(0, MATCH_MS - totalElapsed))}
            </span>
            {segOver && (
              <span className="rounded bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                HẾT 10 PHÚT
              </span>
            )}
            {!segOver && live && !isLiveRunning(live) && (
              <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600">
                TẠM DỪNG
              </span>
            )}
            {live?.tiebreak && (
              <span className="rounded bg-amber-500/10 px-2 py-0.5 text-xs text-amber-600">
                Tie-break {TIEBREAK_TARGET} điểm
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {(["a", "b"] as const).map((side) => {
              const score = live?.tiebreak
                ? match.tb?.[side] ?? 0
                : side === "a"
                  ? match.scoreA
                  : match.scoreB;
              return (
                <div key={side} className="rounded-lg border p-3 text-center">
                  <div className="text-xs uppercase text-muted-foreground">
                    {teamName(side === "a" ? match.teamA : match.teamB)}
                  </div>
                  <div
                    className={
                      fsActive
                        ? "text-7xl font-black tabular-nums leading-none"
                        : "text-5xl font-black tabular-nums"
                    }
                  >
                    {score}
                  </div>
                  {canControl && (
                    <div className="mt-2 flex justify-center gap-1">
                      <Button
                        className="h-11 flex-1"
                        onClick={() => void act({ action: "score", side, delta: 1 })}
                        disabled={busy || !live || match.status === "done"}
                      >
                        <Plus className="size-5" />1
                      </Button>
                      <Button
                        variant="outline"
                        className="h-11"
                        onClick={() => void act({ action: "score", side, delta: -1 })}
                        disabled={busy || !live || match.status === "done"}
                      >
                        <Minus className="size-5" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {segmentScores(match).map((s, i) => (
              <span key={i} className="rounded border px-2 py-1">
                {SEGMENT_LABELS[i]}: {s.a}–{s.b}
              </span>
            ))}
            {match.note && (
              <span className="rounded bg-amber-500/10 px-2 py-1 text-amber-600">
                {match.note}
              </span>
            )}
          </div>
          {canControl && (
            <div className="flex flex-wrap items-end gap-2 rounded-md border p-2">
              <span className="text-xs font-semibold">Nhập tay</span>
              <Input
                className="h-9 w-16 text-center"
                inputMode="numeric"
                value={manualA}
                onChange={(e) => setManualA(e.target.value)}
                placeholder={String(match.scoreA)}
                aria-label="Điểm nhập tay đội trái"
              />
              <span className="text-sm text-muted-foreground">–</span>
              <Input
                className="h-9 w-16 text-center"
                inputMode="numeric"
                value={manualB}
                onChange={(e) => setManualB(e.target.value)}
                placeholder={String(match.scoreB)}
                aria-label="Điểm nhập tay đội phải"
              />
              <Button size="sm" onClick={() => void saveManual()} disabled={busy}>
                Lưu điểm
              </Button>
            </div>
          )}
          {canControl && match.status !== "done" && (
            <div className="flex flex-wrap gap-2">
              {!live && (
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => void act({ action: "start" })}
                  disabled={busy}
                >
                  <Play className="mr-2 size-5" /> Bắt đầu trận
                </Button>
              )}
              {live && (
                <>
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
                      void act({
                        action: isLiveRunning(live) ? "pause" : "resume",
                      })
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
                  <Button onClick={() => void act({ action: "finish" })} disabled={busy}>
                    Kết thúc trận
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => void act({ action: "tiebreak" })}
                    disabled={busy || Boolean(live.tiebreak)}
                  >
                    Tie-break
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
                </>
              )}
            </div>
          )}
          {!canControl && (
            <p className="text-xs text-muted-foreground">
              Chỉ trọng tài / host mới chấm điểm được. Mở bằng link trọng tài của
              trận này.
            </p>
          )}

        </CardContent>
      </Card>

    </div>
  );
}
