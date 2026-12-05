"use client";

import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useTcEvent } from "@/hooks/useTcEvent";
import type { TcEventState } from "@/lib/tc/types";

export function TcRefereeClient({
  code,
  refereeToken,
  initial,
}: {
  code: string;
  refereeToken: string;
  initial: TcEventState;
}) {
  const { state } = useTcEvent(code, initial);

  const teamName = (no: number) =>
    state.teams.find((t) => t.no === no)?.name ?? `Team ${no}`;
  const list = state.matches.filter((m) => m.teamA > 0 && m.teamB > 0);

  return (
    <div className="space-y-4">
      <div>
        <Link
          href={`/tc/${code}`}
          className="mb-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-1 size-3" /> Trang giải
        </Link>
        <h1 className="text-2xl font-bold">Trọng tài · {state.title}</h1>
        <p className="text-sm text-muted-foreground">
          Mỗi trận có bảng tỷ số riêng — mở đúng trận bạn phụ trách.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4 text-primary" /> Danh sách trận
          </CardTitle>
          <CardDescription>
            Nhiều trận chạy song song, mỗi trận một đồng hồ.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {list.length === 0 && (
            <p className="text-sm text-muted-foreground">Chưa có trận nào.</p>
          )}
          {list.map((m) => (
            <Link
              key={m.id}
              href={`/tc/${code}/m/${m.id}?k=${refereeToken}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent"
            >
              <span className="flex items-center gap-2">
                {m.group ? `Bảng ${m.group} · ` : ""}
                {teamName(m.teamA)}
                <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-sm font-bold tabular-nums">
                  {m.scoreA} – {m.scoreB}
                </span>
                {teamName(m.teamB)}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {m.status === "live"
                  ? "đang live →"
                  : m.status === "done"
                    ? "kết thúc"
                    : "mở →"}
              </span>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
