import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Trophy } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import type { TcEventState } from "@/lib/tc/types";
import { PlayerDrawClient } from "./PlayerDrawClient";

export const dynamic = "force-dynamic";

async function fetchEvent(code: string): Promise<TcEventState | null> {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const res = await fetch(`${proto}://${host}/api/tc/${code}`, {
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as TcEventState;
}

export default async function TcPlayerPage({
  params,
}: {
  params: Promise<{ code: string; token: string }>;
}) {
  const { code, token } = await params;
  const state = await fetchEvent(code);
  if (!state) notFound();
  const me = (state.players ?? []).find((p) => p.token === token);

  return (
    <div className="flex flex-col flex-1">
      <header className="border-b">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <Trophy className="size-5 text-primary" />
            Hội Nhóm Pickleball
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {me ? (
          <PlayerDrawClient
            code={code}
            token={token}
            playerId={me.id}
            initial={state}
          />
        ) : (
          <div className="rounded-lg border p-8 text-center">
            <h1 className="text-xl font-bold">Link không hợp lệ</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Link này không thuộc VĐV nào trong giải này. Nhờ host gửi lại link
              riêng của bạn.
            </p>
            <Link
              href={`/tc/${code}`}
              className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-2"
            >
              Xem bảng đấu chung
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
