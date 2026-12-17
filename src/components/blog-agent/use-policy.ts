import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { fetchMonthSpend, fetchPolicyRow, fetchRunCosts, savePolicyRow } from "./api";
import { setRates } from "./cost";
import { defaultPolicy, mergePolicy, monthSpend, type AgentPolicy } from "./policy";

/**
 * The admin's Blog Agent settings (policy.ts). Everyone reads them; only an admin can save them
 * (the database refuses anyone else). Until they load, and if they cannot be read, the built-in
 * defaults are used, which are the Blog Agent's behaviour before these settings existed.
 */
export function usePolicy() {
  const { isAdmin } = useAuth();
  const [policy, setPolicy] = useState<AgentPolicy>(defaultPolicy);
  const [version, setVersion] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [month, setMonth] = useState<{ runs: number; inr: number; calls?: number; source: "server" | "run-log" } | null>(null);

  const refreshMonth = useCallback(async () => {
    // The server's own record of AI calls, once it has any. Until the updated functions are
    // deployed it is empty, so the run log (the browser's estimates) is used instead.
    const server = await fetchMonthSpend();
    if (server.month && server.month.calls > 0) {
      setMonth({ ...server.month, source: "server" });
      return;
    }
    // From the 1st of this month in India; a little earlier is asked for so the time zone cannot cut any off.
    const since = new Date(Date.now() - 32 * 86_400_000).toISOString();
    const r = await fetchRunCosts(since);
    if (r.runs) setMonth({ ...monthSpend(r.runs), source: "run-log" });
  }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      const r = await fetchPolicyRow();
      if (off) return;
      if (!r.error && r.value) {
        const p = mergePolicy(r.value);
        setPolicy(p);
        setRates(p.rates);
      }
      setVersion(r.version ?? null);
      setLoaded(true);
    })();
    refreshMonth();
    return () => {
      off = true;
    };
  }, [refreshMonth]);

  const save = useCallback(
    async (next: AgentPolicy): Promise<{ ok: boolean; error?: string; policy?: AgentPolicy }> => {
      const clean = mergePolicy(next);
      const res = await savePolicyRow(clean, version);
      if (res.conflict) return { ok: false, error: "Someone else changed these settings just now. Reload the page and try again." };
      if (res.exists) return { ok: false, error: "These settings were saved by someone else just now. Reload the page and try again." };
      if (res.error || !res.row) return { ok: false, error: res.error?.message?.toLowerCase().includes("row-level security") ? "Only an admin can change the advanced settings." : res.error?.message || "The settings could not be saved." };
      setPolicy(clean);
      setVersion(Number(res.row.version ?? 1));
      setRates(clean.rates);
      return { ok: true, policy: clean };
    },
    [version],
  );

  return { policy, isAdmin, loaded, save, month, refreshMonth };
}
export type PolicyApi = ReturnType<typeof usePolicy>;
