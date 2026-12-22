import { Loader2, Radar } from "lucide-react";
import { runAll, saveFindState, FIND_CONFIG, type FindState } from "./findSignals";

export default function FindSignalsButton({ state, onChange }: { state: FindState; onChange: (s: FindState) => void }) {
  const busy = Object.values(state.status).includes("running");
  const start = () => {
    let latest = state;
    const apply = (patch: (s: FindState) => FindState) => { latest = patch(latest); onChange(latest); saveFindState(latest); };
    void runAll(apply);
  };
  return (
    <div className="flex flex-col items-center gap-1 py-2">
      <div className="rounded-full p-[2px] shadow-sm" style={{ backgroundImage: FIND_CONFIG.gradient }}>
        <button type="button" onClick={start} disabled={busy} data-testid="find-signals"
          className="inline-flex items-center gap-2 rounded-full bg-background px-8 py-3 text-base font-semibold text-foreground transition hover:bg-muted disabled:opacity-70">
          {busy ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <Radar className="h-5 w-5 text-primary" />}
          {busy ? "Finding signals…" : "Find Signals"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Searches all four sections, plus Apify for the top 5. Uses up to 5 of your 15 searches per hour.</p>
    </div>
  );
}
