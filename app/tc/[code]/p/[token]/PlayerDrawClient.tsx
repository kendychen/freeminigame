"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Dices, Trophy, Users } from "lucide-react";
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

export function PlayerDrawClient({
  code,
  token,
  playerId,
  initial,
}: {
  code: string;
  token: string;
  playerId: string;
  initial: TcEventState;
}) {
  const { state, setState } = useTcEvent(code, initial);
  const [busy, setBusy] = useState(false);

  const me = (state.players ?? []).find((p) => p.id === playerId);
  const myTeam = state.teams.find((t) => t.members.includes(playerId)) ?? null;
  const mates = myTeam
    ? myTeam.members
        .filter((id) => id !== playerId)
        .map((id) => (state.players ?? []).find((p) => p.id === id))
        .filter(Boolean)
    : [];

  const draw = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/tc/${code}/act`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "self-draw", playerToken: token }),
      });
      const json = (await res.json()) as TcEventState & { error?: string };
      if (!res.ok) {
        toast({
          title: "Không bốc được",
          description:
            json.error === "no_slot"
              ? "Đã hết chỗ — báo host giúp."
              : (json.error ?? "Lỗi không xác định"),
          variant: "destructive",
        });
        return;
      }
      setState(json);
      const team = json.teams.find((t) => t.members.includes(playerId));
      if (team) {
        toast({ title: `Bạn vào ${team.name}`, description: `Đội ${team.no}` });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!me) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Link không hợp lệ</CardTitle>
          <CardDescription>
            Link này không thuộc giải nào còn hiệu lực. Nhờ host gửi lại link riêng.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Dices className="size-5 text-primary" /> Bốc đội của bạn
          </CardTitle>
          <CardDescription>
            {state.title} · {state.team_count} đội · mỗi đội 1 Nam A + 1 Nam B + 1
            Nữ A + 1 Nữ B
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-secondary/30 p-4">
            <div className="text-2xl font-bold">{me.name}</div>
            <div className="text-sm text-muted-foreground">
              {me.gender === "M" ? "Nam" : "Nữ"} · trình {me.level}
            </div>
          </div>

          {myTeam ? (
            <div className="space-y-2">
              <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-center">
                <div className="text-sm text-muted-foreground">Bạn thuộc</div>
                <div className="text-3xl font-black text-primary">
                  {myTeam.name}
                </div>
                <div className="text-xs text-muted-foreground">
                  Đội {myTeam.no} · đã chốt, không đổi được
                </div>
              </div>
              {mates.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  Đồng đội: {mates.map((m) => `${m!.name} (${m!.level})`).join(", ")}
                </p>
              )}
            </div>
          ) : state.status === "lobby" ? (
            <Button size="lg" className="w-full" onClick={() => void draw()} disabled={busy}>
              <Dices className="mr-2 size-5" />
              {busy ? "Đang bốc…" : "Bốc đội của tôi"}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              Giải đã bốc xong nhưng bạn chưa có đội — nhờ host bổ sung.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/tc/${code}`}
          className="inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium hover:bg-accent"
        >
          <Users className="size-4" /> Xem bảng đấu chung <ArrowRight className="size-3" />
        </Link>
        <Link
          href="/tc"
          className="inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium hover:bg-accent"
        >
          <Trophy className="size-4" /> Thể lệ
        </Link>
      </div>
    </div>
  );
}
