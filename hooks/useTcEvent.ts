"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import type { TcEventState } from "@/lib/tc/types";

/** Đồng bộ state giải đấu: Supabase Realtime, fallback poll 3s. */
export function useTcEvent(
  code: string,
  initial: TcEventState,
  hostToken?: string | null,
) {
  const [state, setState] = useState<TcEventState>(initial);

  useEffect(() => {
    setState(initial);
  }, [initial]);

  useEffect(() => {
    if (!code) return;
    let active = true;
    let poll: ReturnType<typeof setInterval> | undefined;
    const url = hostToken
      ? `/api/tc/${code}?host=${encodeURIComponent(hostToken)}`
      : `/api/tc/${code}`;

    const refresh = async () => {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok && active) {
        setState((await res.json()) as TcEventState);
      }
    };

    const sb = getSupabaseBrowser();
    const channel = sb
      .channel(`tc:${code}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "tc_events",
          filter: `code=eq.${code}`,
        },
        (payload: { new: TcEventState }) => {
          if (!active) return;
          setState((prev) => ({ ...payload.new, players: payload.new.players ?? prev.players }));
        },
      )
      .subscribe((status: string) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          poll = setInterval(() => void refresh(), 3000);
        }
      });

    return () => {
      active = false;
      if (poll) clearInterval(poll);
      sb.removeChannel(channel);
    };
  }, [code, hostToken]);

  return { state, setState };
}
