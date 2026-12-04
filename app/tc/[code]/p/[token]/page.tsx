import Link from "next/link";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { createServiceClient } from "@/lib/supabase/service";
import type { TcEventState, TcPlayer } from "@/lib/tc/types";
import { PlayerDrawClient } from "./PlayerDrawClient";

export const dynamic = "force-dynamic";

interface Row extends TcEventState {
  host_token?: string;
}

/** Đọc thẳng DB (token là bí mật nên không lấy qua API công khai). */
async function loadByToken(
  code: string,
  token: string,
): Promise<
  { state: TcEventState; me: TcPlayer | null } | { state: null; me: null }
> {
  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return { state: null, me: null };
  }
  const { data } = await sb.from("tc_events").select("*").eq("code", code).maybeSingle();
  if (!data) return { state: null, me: null };
  const row = data as unknown as Row;
  const players = Array.isArray(row.players) ? row.players : [];
  const me = players.find((p) => p.token === token) ?? null;
  const { host_token, ...rest } = row;
  void host_token;
  const state: TcEventState = {
    ...rest,
    players: players.map((p) => ({ ...p, token: undefined })),
  };
  return { state, me };
}

export default async function TcPlayerPage({
  params,
}: {
  params: Promise<{ code: string; token: string }>;
}) {
  const { code, token } = await params;
  const { state, me } = await loadByToken(code, token);
  if (!state) notFound();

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
