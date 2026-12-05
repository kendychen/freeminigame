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
        (payload: {
          new: TcEventState & {
            host_token?: string;
            referee_token?: string;
          };
        }) => {
          if (!active) return;
          // Token (host / trọng tài / link riêng của VĐV-đội) không bao giờ đưa
          // vào state của người xem công khai — realtime gửi nguyên dòng DB.
          const { host_token, referee_token, ...row } = payload.new;
          void host_token;
          void referee_token;
          setState((prev) => ({
            ...row,
            players: (row.players ?? prev.players).map((p) =>
              hostToken ? p : { ...p, token: undefined },
            ),
            teams: (row.teams ?? prev.teams).map((t) =>
              hostToken ? t : { ...t, token: undefined },
            ),
          }));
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
