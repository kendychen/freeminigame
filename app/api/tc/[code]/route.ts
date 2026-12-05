import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const FIELDS =
  "code, title, status, team_count, male_per_team, female_per_team, team_names, players, teams, draw, matches, live, created_at, updated_at, expires_at";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ code: string }> },
) {
  const { code } = await ctx.params;
  const hostToken =
    new URL(req.url).searchParams.get("host") ??
    req.headers.get("x-tc-host") ??
    "";
  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return NextResponse.json({ error: "backend_unconfigured" }, { status: 503 });
  }
  const { data, error } = await sb
    .from("tc_events")
    .select(`${FIELDS}, host_token, referee_token`)
    .eq("code", code)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (new Date(data.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "expired" }, { status: 410 });
  }

  const { host_token, referee_token, ...rest } = data as Record<string, unknown> & {
    host_token?: string;
    referee_token?: string;
    players?: Array<Record<string, unknown>>;
  };
  const isHost = Boolean(host_token) && hostToken === host_token;
  // Token của VĐV = chìa khoá bốc hộ → chỉ host được thấy.
  const players = (rest.players ?? []).map((p) =>
    isHost ? p : { ...p, token: undefined },
  );
  const teams = ((rest.teams ?? []) as Array<Record<string, unknown>>).map((t) =>
    isHost ? t : { ...t, token: undefined },
  );

  return NextResponse.json(
    { ...rest, players, teams, isHost, referee_token: isHost ? referee_token : undefined },
    { headers: { "Cache-Control": "no-store" } },
  );
}
