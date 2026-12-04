import Link from "next/link";
import { notFound } from "next/navigation";
import { Trophy } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { createServiceClient } from "@/lib/supabase/service";
import type { TcEventState } from "@/lib/tc/types";
import { TcRefereeClient } from "./TcRefereeClient";

export const dynamic = "force-dynamic";

type Row = Omit<TcEventState, "referee_token"> & {
  host_token?: string;
  referee_token?: string | null;
};

async function load(
  code: string,
  token: string,
): Promise<{ state: TcEventState | null }> {
  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return { state: null };
  }
  const { data } = await sb
    .from("tc_events")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  if (!data) return { state: null };
  const row = data as unknown as Row;
  if (!row.referee_token || row.referee_token !== token) return { state: null };
  const { host_token, referee_token, ...rest } = row;
  void host_token;
  void referee_token;
  const state: TcEventState = {
    ...rest,
    players: (rest.players ?? []).map((p) => ({ ...p, token: undefined })),
  };
  return { state };
}

export default async function TcRefereePage({
  params,
}: {
  params: Promise<{ code: string; token: string }>;
}) {
  const { code, token } = await params;
  const { state } = await load(code, token);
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
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <TcRefereeClient
          code={code}
          refereeToken={token}
          initial={state}
        />
      </main>
    </div>
  );
}
