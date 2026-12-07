import { AlertTriangle, CheckCircle2, CloudOff, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BlogAgentApi, Conflict } from "./store";

const show = (v: unknown): string => {
  if (v === undefined || v === null || v === "") return "(empty)";
  const t = typeof v === "string" ? v : JSON.stringify(v);
  return t.length > 160 ? `${t.slice(0, 160)}…` : t;
};
const get = (o: unknown, path: string) => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), o);

/** Shows whether everything is saved in the shared database, and warns when it is not. */
export function SaveIndicator({ api }: { api: BlogAgentApi }) {
  const { phase, pending, lastSavedAt, error, syncNow } = api.sync;
  const base = "flex flex-wrap items-center gap-2 text-xs";
  if (phase === "saving")
    return (
      <p className={`${base} text-muted-foreground`} role="status" data-testid="save-status">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
      </p>
    );
  if (phase === "unsaved")
    return (
      <p className={`${base} text-muted-foreground`} role="status" data-testid="save-status">
        <Loader2 className="h-3.5 w-3.5" /> Saving soon… ({pending} change{pending > 1 ? "s" : ""} not yet in the shared database)
      </p>
    );
  if (phase === "offline")
    return (
      <p className={`${base} text-amber-900`} role="status" data-testid="save-status">
        <CloudOff className="h-3.5 w-3.5" /> Offline: {pending} change{pending > 1 ? "s are" : " is"} kept on this computer and will be uploaded when the connection returns.
        <Button type="button" size="sm" variant="outline" className="h-6 gap-1 px-2" onClick={() => void syncNow()}>
          <RefreshCw className="h-3 w-3" /> Try now
        </Button>
      </p>
    );
  if (phase === "error")
    return (
      <p className={`${base} text-destructive`} role="alert" data-testid="save-status">
        <AlertTriangle className="h-3.5 w-3.5" /> Not saved: {error || "the shared database did not accept the change."} {pending} change{pending > 1 ? "s are" : " is"} kept on this computer.
        <Button type="button" size="sm" variant="outline" className="h-6 px-2" onClick={() => void syncNow()}>
          Try again
        </Button>
      </p>
    );
  if (phase === "conflict")
    return (
      <p className={`${base} text-amber-900`} role="alert" data-testid="save-status">
        <AlertTriangle className="h-3.5 w-3.5" /> Someone else changed the same thing. Choose which version to keep.
      </p>
    );
  return (
    <p className={`${base} text-muted-foreground`} role="status" data-testid="save-status">
      <CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> All changes saved in the shared database{lastSavedAt ? ` (last at ${lastSavedAt})` : ""}. Everyone with access sees the same blogs on any computer.
    </p>
  );
}

function ConflictCard({ c, api }: { c: Conflict; api: BlogAgentApi }) {
  const { resolveConflict } = api.sync;
  const deleted = c.theirs === null;
  return (
    <div className="space-y-3 text-sm" data-testid="conflict">
      <div>
        <b>{c.title}</b>
        <p className="text-muted-foreground">
          {deleted
            ? "Someone else deleted this, but you changed it on this computer."
            : "Someone else saved a change to this while you were changing it. Everything that did not clash was combined for you. Only the parts below need your choice."}
        </p>
      </div>
      {!deleted && (
        <ul className="space-y-2">
          {c.fields.map((f) => (
            <li key={f} className="rounded-md border p-2">
              <div className="font-medium">{f}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div><span className="text-xs uppercase text-muted-foreground">Yours</span><div className="break-words">{show(get(c.mine, f))}</div></div>
                <div><span className="text-xs uppercase text-muted-foreground">Theirs</span><div className="break-words">{show(get(c.theirs, f))}</div></div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <DialogFooter className="gap-2 sm:justify-start">
        <Button type="button" onClick={() => resolveConflict(c.key, "mine")}>{deleted ? "Keep mine (save it again)" : "Keep my version"}</Button>
        <Button type="button" variant="outline" onClick={() => resolveConflict(c.key, "theirs")}>{deleted ? "Accept the deletion" : "Use their version"}</Button>
        {c.kind === "blog" && !deleted && (
          <Button type="button" variant="outline" onClick={() => resolveConflict(c.key, "copy")}>Use theirs and keep mine as a copy</Button>
        )}
      </DialogFooter>
    </div>
  );
}

/** Asks which version to keep when two people changed the same thing. Nothing is overwritten until a person chooses. */
export function ConflictDialog({ api }: { api: BlogAgentApi }) {
  const first = api.sync.conflicts[0];
  return (
    <Dialog open={!!first} onOpenChange={() => undefined}>
      <DialogContent className="max-h-[90vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Two versions of the same thing</DialogTitle>
          <DialogDescription>
            {api.sync.conflicts.length > 1 ? `${api.sync.conflicts.length} items need a choice. ` : ""}Nothing has been lost. Your version is kept on this computer until you choose.
          </DialogDescription>
        </DialogHeader>
        {first && <ConflictCard c={first} api={api} />}
      </DialogContent>
    </Dialog>
  );
}

/** A clear warning while the connection is down. Work continues and is merged when it returns. */
export function OfflineBanner({ api }: { api: BlogAgentApi }) {
  if (!api.sync.offline) return null;
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert" data-testid="offline-banner">
      <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <div className="font-medium">You are offline, or the shared database cannot be reached.</div>
        <p>You can keep working. Your changes are saved on this computer and will be merged into the shared database when the connection returns. Other people will not see them until then.</p>
      </div>
    </div>
  );
}
