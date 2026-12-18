import { useState } from "react";
import { AlertTriangle, CheckCircle2, CloudOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BlogAgentApi } from "./store";

type Sync = BlogAgentApi["sync"];

/** What the save state means in plain words, for one Settings section. */
export function saveStatus(sync: Pick<Sync, "phase" | "pending" | "lastSavedAt" | "error">): { text: string; chip: string | null; tone: "ok" | "wait" | "warn" | "bad" } {
  const n = sync.pending;
  const changes = `${n} change${n === 1 ? "" : "s"}`;
  switch (sync.phase) {
    case "saving":
      return { text: "Saving…", chip: "Saving…", tone: "wait" };
    case "unsaved":
      return { text: `Saving soon… (${changes} not saved yet)`, chip: "Saving soon…", tone: "wait" };
    case "offline":
      return { text: `Offline: ${changes} kept on this computer and saved when the connection returns.`, chip: "Offline", tone: "warn" };
    case "error":
      return { text: `Not saved: ${sync.error || "the shared database did not accept the change."} ${changes} kept on this computer.`, chip: "Not saved", tone: "bad" };
    case "conflict":
      return { text: "Someone else changed the same thing. Choose which version to keep at the top of the page.", chip: "Conflict", tone: "warn" };
    default:
      return { text: sync.lastSavedAt ? `Saved at ${sync.lastSavedAt}` : "All changes saved", chip: null, tone: "ok" };
  }
}

/** A Save button and the save status, shown at the bottom of a Settings section. */
export default function SectionSaveBar({ sync }: { sync: Sync }) {
  const [busy, setBusy] = useState(false);
  const st = saveStatus(sync);
  const working = busy || sync.phase === "saving";
  const color = st.tone === "bad" ? "text-destructive" : st.tone === "warn" ? "text-amber-900" : "text-muted-foreground";
  const Icon = working || st.tone === "wait" ? Loader2 : st.tone === "ok" ? CheckCircle2 : sync.phase === "offline" ? CloudOff : AlertTriangle;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 border-t pt-3" data-testid="section-save">
      <Button
        type="button"
        size="sm"
        disabled={working}
        data-testid="section-save-button"
        onClick={async () => {
          setBusy(true);
          try {
            await sync.syncNow();
          } finally {
            setBusy(false);
          }
        }}
      >
        {working ? "Saving…" : "Save"}
      </Button>
      <p className={`flex items-center gap-1.5 text-xs ${color}`} role="status" data-testid="section-save-status">
        <Icon className={`h-3.5 w-3.5 ${working || st.tone === "wait" ? "animate-spin" : st.tone === "ok" ? "text-green-600" : ""}`} />
        {st.text}
      </p>
    </div>
  );
}
