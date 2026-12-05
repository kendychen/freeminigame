import Link from "next/link";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { createServiceClient } from "@/lib/supabase/service";
import type { TcEventState, TcTeam } from "@/lib/tc/types";
import { TeamDrawClient } from "./TeamDrawClient";

export const dynamic = "force-dynamic";

async function load(
  code: string,
  token: string,
): Promise<{ state: TcEventState; team: TcTeam | null } | { state: null; team: null }> {
  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return { state: null, team: null };
  }
  const { data } = await sb
    .from("tc_events")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  if (!data) return { state: null, team: null };
  const row = data as unknown as TcEventState & {
    host_token?: string;
    referee_token?: string | null;
  };
  const teams = Array.isArray(row.teams) ? row.teams : [];
  const team = teams.find((t) => t.token === token) ?? null;
  const { host_token, referee_token, ...rest } = row;
  void host_token;
  void referee_token;
  return {
    state: {
      ...rest,
      players: (rest.players ?? []).map((p) => ({ ...p, token: undefined })),
      teams: teams.map((t) => ({ ...t, token: undefined })),
    },
    team,
  };
}

export default async function TcTeamPage({
  params,
}: {
  params: Promise<{ code: string; token: string }>;
}) {
  const { code, token } = await params;
  const data = await load(code, token);
  if (!data.state) notFound();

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
        {data.team ? (
          <TeamDrawClient
            code={code}
            token={token}
            teamNo={data.team.no}
            initial={data.state}
          />
        ) : (
          <div className="rounded-lg border p-8 text-center">
            <h1 className="text-xl font-bold">Link không hợp lệ</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Link này không thuộc đội nào trong giải. Nhờ BTC gửi lại link của
              đội bạn.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
