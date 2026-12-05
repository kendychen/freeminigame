import Link from "next/link";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { createServiceClient } from "@/lib/supabase/service";
import type { TcEventState } from "@/lib/tc/types";
import { MatchBoardClient } from "./MatchBoardClient";

export const dynamic = "force-dynamic";

async function load(
  code: string,
  matchId: string,
): Promise<{ state: TcEventState } | null> {
  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return null;
  }
  const { data } = await sb
    .from("tc_events")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as TcEventState & {
    host_token?: string;
    referee_token?: string | null;
  };
  const { host_token, referee_token, ...rest } = row;
  void host_token;
  void referee_token;
  const matches = Array.isArray(rest.matches) ? rest.matches : [];
  if (!matches.some((m) => m.id === matchId)) return null;
  return {
    state: {
      ...rest,
      players: (rest.players ?? []).map((p) => ({ ...p, token: undefined })),
    },
  };
}

export default async function TcMatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string; matchId: string }>;
  searchParams: Promise<{ host?: string; k?: string }>;
}) {
  const { code, matchId } = await params;
  const sp = await searchParams;
  const data = await load(code, matchId);
  if (!data) notFound();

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
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <MatchBoardClient
          code={code}
          matchId={matchId}
          initial={data.state}
          hostTokenFromUrl={sp.host ?? null}
          refereeTokenFromUrl={sp.k ?? null}
        />
      </main>
    </div>
  );
}
