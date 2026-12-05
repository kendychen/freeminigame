"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Dices } from "lucide-react";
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
import type { TcEventState } from "@/lib/tc/types";

export function TeamDrawClient({
  code,
  token,
  teamNo,
  initial,
}: {
  code: string;
  token: string;
  teamNo: number;
  initial: TcEventState;
}) {
  const { state, setState } = useTcEvent(code, initial);
  const [busy, setBusy] = useState(false);

  const team = state.teams.find((t) => t.no === teamNo) ?? null;
  const nameOf = (id: string) =>
    (state.players ?? []).find((p) => p.id === id)?.name ?? "?";

  const draw = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/tc/${code}/act`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "team-draw", teamToken: token }),
      });
      const json = (await res.json()) as TcEventState & { error?: string };
      if (!res.ok) {
        toast({
          title: "Không bốc được",
          description: json.error ?? "Lỗi không xác định",
          variant: "destructive",
        });
        return;
      }
      setState(json);
      const g = json.teams.find((t) => t.no === teamNo)?.group;
      if (g) toast({ title: `Đội ${teamNo} vào Bảng ${g}`, description: "Chúc may mắn!" });
    } finally {
      setBusy(false);
    }
  };

  const groups: Array<"A" | "B"> = ["A", "B"];
  const drawnCount = state.teams.filter((t) => t.group).length;
  const allDrawn = state.teams.length > 0 && drawnCount >= state.teams.length;

  return (
    <div className="space-y-4">
      <div>
        <Link
          href={`/tc/${code}`}
          className="mb-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-1 size-3" /> Trang giải
        </Link>
        <h1 className="text-2xl font-bold">
          {team?.name ?? `Team ${teamNo}`} · bốc bảng
        </h1>
        <p className="text-sm text-muted-foreground">{state.title}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Dices className="size-5 text-primary" /> Bốc bảng đấu
          </CardTitle>
          <CardDescription>
            Đại diện đội bấm 1 lần để bốc vào Bảng A hoặc Bảng B. Bốc xong không
            đổi được.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-secondary/30 p-4">
            <div className="text-lg font-semibold">
              {team?.name ?? `Team ${teamNo}`}
            </div>
            <ul className="mt-1 text-sm text-muted-foreground">
              {(team?.members ?? []).map((id) => (
                <li key={id}>· {nameOf(id)}</li>
              ))}
            </ul>
          </div>

          {team?.group ? (
            <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-center">
              <div className="text-sm text-muted-foreground">Đội bạn ở</div>
              <div className="text-3xl font-black text-primary">
                Bảng {team.group}
              </div>
            </div>
          ) : (
            <Button size="lg" className="w-full" onClick={() => void draw()} disabled={busy}>
              <Dices className="mr-2 size-5" />
              {busy ? "Đang bốc…" : "Bốc bảng của đội tôi"}
            </Button>
          )}

          <div className="space-y-1 text-center text-xs text-muted-foreground">
            <p>
              {drawnCount}/{state.teams.length} đội đã bốc
              {allDrawn
                ? " · đã sinh lịch đấu"
                : ` · còn ${state.teams.length - drawnCount} đội`}
            </p>
            {allDrawn && (
              <Link
                href={`/tc/${code}`}
                className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-2"
              >
                Xem lịch đấu <ArrowLeft className="size-3 rotate-180" />
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bảng đấu hiện tại</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3">
          {groups.map((g) => (
            <div key={g} className="rounded-lg border p-3">
              <div className="text-sm font-semibold">Bảng {g}</div>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {state.teams
                  .filter((t) => t.group === g)
                  .sort((a, b) => a.no - b.no)
                  .map((t) => (
                    <li key={t.no}>· {t.name}</li>
                  ))}
                {state.teams.every((t) => t.group !== g) && <li>chưa có đội</li>}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
