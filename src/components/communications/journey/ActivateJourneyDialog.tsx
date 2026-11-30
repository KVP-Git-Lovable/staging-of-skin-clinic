import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { parseCanvas } from "@/lib/comms/journeyGraph";
import { audienceSummary, invokeJourneyActions, type Journey } from "@/lib/comms/journeys";
import { summarizeSchedule } from "@/lib/comms/schedule";
import { JOURNEY_SCHEDULER_ENABLED, JOURNEY_SCHEDULER_OFF_NOTICE } from "@/lib/comms/journeyScheduler";

type Preview = { total: number; without_phone: number; opted_out?: number; excluded?: number };

export function ActivateJourneyDialog({
  journey,
  onOpenChange,
}: {
  journey: Journey | null;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
    if (!journey) return;
    invokeJourneyActions<Preview>({ action: "audience-preview", audience_config: journey.audience_config, journey_id: journey.id })
      .then(setPreview)
      .catch((e: Error) => setPreviewError(e.message));
  }, [journey]);

  const activate = useMutation({
    mutationFn: () => invokeJourneyActions<{ enrolled?: number; scheduled?: boolean; warnings?: string[] }>({ action: "activate", journey_id: journey!.id }),
    onSuccess: (r) => {
      toast.success(r.scheduled ? "Journey activated — patients are enrolled at each scheduled run" : r.enrolled !== undefined ? `Journey activated — ${r.enrolled} patients enrolled` : "Journey activated");
      r.warnings?.forEach((w) => toast.warning(w));
      qc.invalidateQueries({ queryKey: ["comms-journeys"] });
      qc.invalidateQueries({ queryKey: ["comms-journey", journey?.id] });
      qc.invalidateQueries({ queryKey: ["comms-journey-stats"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const messages = journey ? parseCanvas(journey.canvas_data).nodes.filter((n) => n.type === "message") : [];
  const marketing = messages.some((m) => m.data.template_category === "MARKETING");
  const adSteps = journey ? parseCanvas(journey.canvas_data).nodes.filter((n) => n.type === "meta_ad") : [];

  return (
    <AlertDialog open={!!journey} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Activate "{journey?.name}"?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm">
              <p>
                {journey?.schedule
                  ? `Nobody is enrolled yet. Each scheduled run (${summarizeSchedule(journey.schedule)}) enrolls whoever matches on that day${JOURNEY_SCHEDULER_ENABLED ? " and sends them real WhatsApp messages." : "."}`
                  : JOURNEY_SCHEDULER_ENABLED
                    ? "Activating enrolls the audience and starts sending real WhatsApp messages right away."
                    : "Activating enrolls the audience right away."}
              </p>
              <p>Audience: {audienceSummary(journey?.audience_config ?? null)}</p>
              <p className="font-medium text-foreground">
                {previewError ? previewError : preview ? `${preview.total} patient${preview.total === 1 ? "" : "s"} ${journey?.schedule ? "match today" : "will be enrolled"}${preview.opted_out ? ` (${preview.opted_out} skipped: opted out)` : ""}${preview.excluded ? ` (${preview.excluded} excluded from this journey)` : ""}` : "Counting audience…"}
              </p>
              <p>{messages.length} WhatsApp template step{messages.length === 1 ? "" : "s"}.</p>
              {adSteps.length > 0 && (
                <p className="rounded-md bg-warning/10 p-2 text-warning">
                  This journey has {adSteps.length} Meta Ad step{adSteps.length === 1 ? "" : "s"}. Activating replaces the audience on{" "}
                  {adSteps.map((n) => n.data.ad_set_name || "the chosen ad set").join(", ")}, applies any ad dates and budget chosen on the step,
                  and uploads each patient who reaches it (hashed phone and email) to Meta. This affects live ad spend. Admins and managers only.
                </p>
              )}
              {!JOURNEY_SCHEDULER_ENABLED && (
                <p className="flex gap-2 rounded-md bg-warning/10 p-2 text-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {JOURNEY_SCHEDULER_OFF_NOTICE}
                </p>
              )}
              {marketing && (
                <p className="flex gap-2 rounded-md bg-warning/10 p-2 text-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  This journey uses MARKETING templates. There is no opt-out list yet, so every patient in the audience will receive them.
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {/* Not just a caption: activating asks comms-journey-actions to run the first batch
              immediately, and it does that the moment LOVABLE_CRON_SECRET exists - it calls the
              sender itself and does not wait for a scheduled task. So while the scheduler is off
              this has to actually block, not only warn. */}
          <Button
            disabled={!preview || activate.isPending || !JOURNEY_SCHEDULER_ENABLED}
            title={JOURNEY_SCHEDULER_ENABLED ? undefined : JOURNEY_SCHEDULER_OFF_NOTICE}
            onClick={() => activate.mutate()}
          >
            {activate.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Activate
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
