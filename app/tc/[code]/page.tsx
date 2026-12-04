import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Trophy } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AuthNavLink } from "@/components/nav/AuthNavLink";
import type { TcEventState } from "@/lib/tc/types";
import { TcClient } from "./TcClient";

export const dynamic = "force-dynamic";

async function fetchEvent(
  code: string,
  hostToken?: string | null,
): Promise<TcEventState | null> {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const qs = hostToken ? `?host=${encodeURIComponent(hostToken)}` : "";
  const res = await fetch(`${proto}://${host}/api/tc/${code}${qs}`, {
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as TcEventState;
}

export default async function TcPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ host?: string }>;
}) {
  const { code } = await params;
  const sp = await searchParams;
  const state = await fetchEvent(code, sp.host ?? null);
  if (!state) notFound();

  return (
    <div className="flex flex-col flex-1">
      <header className="border-b">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <Trophy className="size-5 text-primary" />
            Hội Nhóm Pickleball
          </Link>
          <div className="flex items-center gap-2">
            <AuthNavLink />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <TcClient
          code={code}
          initial={state}
          hostTokenFromUrl={sp.host ?? null}
        />
      </main>
    </div>
  );
}
