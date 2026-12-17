import { useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import { fetchRuns } from "./api";
import { deepModeAdvice } from "./picture-plan";
import { defaultPolicy, estimateRun, levelOf, pictureInr, withinLimits, type AgentPolicy } from "./policy";
import { runBlogAgent } from "./run";
import type { BlogAgentApi } from "./store";
import type { AgentRun } from "./types";

/**
 * The state of the Blog Agent button. It lives in the tab (not in the Home screen), so a run keeps showing its
 * progress if someone opens a draft and comes back.
 */
export function useAgentRun(api: BlogAgentApi, policy: AgentPolicy = defaultPolicy(), onFinished?: () => void) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const stopRef = useRef(false);
  const [mode, setMode] = useState<"quick" | "deep">("quick");
  const [run, setRun] = useState<AgentRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const settings = api.state.settings;
  // The spending cap and runs a day are settings (Settings > Spending), never above the limits an admin set.
  const { runCapInr: cap, dailyRuns: limit } = withinLimits(settings, policy);

  const start = async () => {
    setNote("");
    // A soft daily limit, so one person cannot spend by accident. If the run log is not set up yet, this check is skipped.
    const log = await fetchRuns(60);
    if (log.runs) {
      const today = new Date().toDateString();
      const n = log.runs.filter((r) => new Date(r.createdAt).toDateString() === today).length;
      if (n >= limit) {
        setNote(`The daily limit of ${limit} runs has been reached. You can change it in Settings.`);
        return;
      }
    } else {
      setNote("The run log is not set up yet, so this run will not be listed in Runs. Apply the Blog Agent database update to turn it on.");
    }
    stopRef.current = false;
    setBusy(true);
    setRun(null);
    const done = await runBlogAgent({ getApi: () => apiRef.current, mode, capInr: cap, isStopped: () => stopRef.current, onChange: setRun });
    setRun(done);
    setBusy(false);
    onFinished?.();
    if (done.status === "done") toast({ title: `${done.draftIds.length} drafts are ready to review`, description: "Saved as drafts. Nothing was published." });
    else if (done.status === "stopped") toast({ title: "Stopped", description: done.draftIds.length ? "Drafts already written are kept." : undefined });
    else toast({ title: "The run did not finish", description: done.error, variant: "destructive" });
  };
  const stop = () => {
    stopRef.current = true;
  };
  // What Deep mode can do with the current cap and quality level, shown beside the Mode choice.
  const level = policy.levels[levelOf(settings)];
  const picQuality = settings.picQuality ?? level.picQuality;
  const deepAdvice =
    mode === "deep"
      ? deepModeAdvice({
          capInr: cap,
          pictureInr: pictureInr(picQuality, policy.rates),
          maxAiPictures: Math.max(0, Math.min(4, settings.maxAiPictures ?? level.maxAiPictures)),
          writingInr: estimateRun(level, policy.rates).quickInr,
        })
      : null;
  return { mode, setMode, cap, run, busy, note, start, stop, deepAdvice };
}
export type AgentRunApi = ReturnType<typeof useAgentRun>;

