import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const FIELDS =
  "code, title, status, team_count, male_per_team, female_per_team, team_names, players, teams, draw, matches, live, created_at, updated_at, expires_at";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ code: string }> },
) {
  const { code } = await ctx.params;
  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return NextResponse.json({ error: "backend_unconfigured" }, { status: 503 });
  }
  const { data, error } = await sb
    .from("tc_events")
    .select(FIELDS)
    .eq("code", code)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (new Date(data.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "expired" }, { status: 410 });
  }
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
