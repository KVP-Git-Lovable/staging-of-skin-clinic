import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FaceFault } from "@/hooks/useMyAttendanceDay";

/**
 * Shown when the app itself broke while checking somebody's face (the selfie would not upload, or the face service
 * did not answer). One failure is enough: they may try again, or record the day without face verification.
 *
 * It is not offered when a face simply does not match the profile photo - that is the check doing its job.
 * A day recorded this way is saved as "bypassed" and flagged for review, never as verified.
 */
export function FaceFaultPrompt({ fault, busy, onTryAgain, onContinue }: {
  fault: FaceFault | null; busy: boolean; onTryAgain: () => void; onContinue: () => void;
}) {
  if (!fault) return null;
  const ending = fault.kind === "check_out";
  return (
    <div role="alert" data-testid="face-fault-prompt" className="rounded-lg border border-warning/40 bg-warning/10 p-4 space-y-3">
      <p className="flex items-start gap-2 text-sm font-medium">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        {fault.reason === "upload"
          ? "Your selfie could not be uploaded, so your face could not be checked."
          : "Face verification ran into a problem, so your face could not be checked."}
      </p>
      <p className="text-xs text-muted-foreground">
        This is a problem with the app, not with you. You can try again, or {ending ? "end your day" : "start your day"} without face verification.
        Your attendance is recorded and flagged for your manager to review.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" className="min-h-11 w-full sm:w-auto" disabled={busy} onClick={onTryAgain} data-testid="face-fault-retry">
          Try again
        </Button>
        <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy} onClick={onContinue} data-testid="face-fault-continue">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {ending ? "End my day without face verification" : "Start my day without face verification"}
        </Button>
      </div>
    </div>
  );
}
