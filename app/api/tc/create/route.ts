import { NextResponse } from "next/server";
import { customAlphabet } from "nanoid";
import { createServiceClient } from "@/lib/supabase/service";
import { createClient } from "@/lib/supabase/server";
import { isValidGender } from "@/lib/tc/rules";
import type { TcPlayer } from "@/lib/tc/types";

const codeGen = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 6);
const idGen = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 10);
const tokenGen = customAlphabet(
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  32,
);

interface CreateBody {
  title?: string;
  teamCount?: number;
  malePerTeam?: number;
  femalePerTeam?: number;
  teamNames?: string[];
  players?: Array<{ name?: string; gender?: string; level?: string }>;
}

export async function POST(req: Request) {
  let body: CreateBody = {};
  try {
    body = (await req.json()) as CreateBody;
  } catch {
    body = {};
  }

  const teamCount = Math.max(2, Math.min(16, body.teamCount ?? 8));
  const malePerTeam = Math.max(1, Math.min(6, body.malePerTeam ?? 2));
  const femalePerTeam = Math.max(1, Math.min(6, body.femalePerTeam ?? 2));
  const title = (body.title?.trim() || "Pickleball Team Challenge").slice(0, 100);
  const teamNames = (body.teamNames ?? [])
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, teamCount);

  const seen = new Set<string>();
  const players: TcPlayer[] = (body.players ?? [])
    .map((p) => ({
      name: (p.name ?? "").trim().slice(0, 40),
      gender: (p.gender ?? "").toUpperCase(),
      level: ((p.level ?? "B").toUpperCase() === "A" ? "A" : "B") as "A" | "B",
    }))
    .filter((p) => p.name.length > 0 && isValidGender(p.gender))
    .filter((p) => {
      const key = p.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 200)
    .map((p) => ({
      id: idGen(),
      name: p.name,
      gender: p.gender as "M" | "F",
      level: p.level,
      token: tokenGen(),
      joinedAt: Date.now(),
    }));

  // Người tạo đang đăng nhập → gắn chủ sở hữu để hiện trong Bảng điều khiển.
  let ownerId: string | null = null;
  try {
    const auth = await createClient();
    const { data } = await auth.auth.getUser();
    ownerId = data.user?.id ?? null;
  } catch {
    ownerId = null;
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return NextResponse.json({ error: "backend_unconfigured" }, { status: 503 });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = codeGen();
    const hostToken = tokenGen();
    const refereeToken = tokenGen();
    const { error } = await supabase.from("tc_events").insert({
      code,
      host_token: hostToken,
      referee_token: refereeToken,
      owner_id: ownerId,
      title,
      team_count: teamCount,
      male_per_team: malePerTeam,
      female_per_team: femalePerTeam,
      team_names: teamNames,
      players,
      teams: [],
      matches: [],
      status: "lobby",
    });
    if (!error) {
      return NextResponse.json({ code, host_token: hostToken });
    }
    if (!String(error.message).toLowerCase().includes("duplicate")) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "collision" }, { status: 500 });
}
