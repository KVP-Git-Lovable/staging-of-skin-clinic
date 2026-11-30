import { useQuery } from "@tanstack/react-query";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  conditionMet, EARLY_EXIT_CONDITIONS, RESPONSE_LABELS, responseTarget, upstreamMessageNodes,
  type CanvasData, type DelayUnit, type JourneyNode, type JourneyNodeData, type ResponseCondition,
} from "@/lib/comms/journeyGraph";

const PRESETS: { label: string; value: number; unit: DelayUnit }[] = [
  { label: "Immediately", value: 0, unit: "hours" },
  { label: "30 minutes", value: 30, unit: "minutes" },
  { label: "1 hour", value: 1, unit: "hours" },
  { label: "6 hours", value: 6, unit: "hours" },
  { label: "24 hours", value: 24, unit: "hours" },
];

const stepName = (n: JourneyNode) => n.data.label || n.data.template_name || "Message";

/** How the messages sent so far would split. Replies are not counted here. */
function LiveCounts({ journeyId, targetId, condition }: { journeyId: string; targetId: string; condition: ResponseCondition }) {
  const { data } = useQuery({
    queryKey: ["comms-journey-response-counts", journeyId, targetId],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("comms_journey_message_log")
        .select("status, delivery_status")
        .eq("journey_id", journeyId).eq("node_id", targetId).eq("channel", "whatsapp")
        .limit(1000);
      if (error) throw error;
      return (data ?? []).filter((m) => m.status !== "skipped");
    },
  });
  if (!data?.length) return null;
  const yes = data.filter((m) => conditionMet(condition, m, false)).length;
  return <p className="text-xs text-muted-foreground">So far: <span className="text-success">{yes} Yes</span> · <span className="text-destructive">{data.length - yes} No</span></p>;
}

export function MessageResponsePanel({
  node, canvas, journeyId, readOnly, onChange,
}: {
  node: JourneyNode;
  canvas: CanvasData;
  journeyId?: string;
  readOnly: boolean;
  onChange: (data: Partial<JourneyNodeData>) => void;
}) {
  const d = node.data;
  const upstream = upstreamMessageNodes(canvas, node.id);
  const target = responseTarget(canvas, node);
  const condition = d.response_condition;
  const value = d.wait_value ?? 1;
  const unit = d.wait_unit ?? "hours";
  const preset = PRESETS.find((p) => p.value === value && (p.value === 0 || p.unit === unit));
  const counts = condition && condition !== "replied" && condition !== "not_replied";

  return (
    <div className="space-y-3">
      <div>
        <Label>Message to check</Label>
        <Select value={target?.id ?? ""} disabled={readOnly || upstream.length === 0} onValueChange={(v) => onChange({ target_node_id: v })}>
          <SelectTrigger className="mt-1.5" aria-label="Message to check"><SelectValue placeholder="Choose an earlier message" /></SelectTrigger>
          <SelectContent>{upstream.map((m) => <SelectItem key={m.id} value={m.id}>{stepName(m)}</SelectItem>)}</SelectContent>
        </Select>
        {upstream.length === 0 && <p className="mt-1 text-xs text-destructive">Connect a Message step before this one.</p>}
        {upstream.length > 0 && !target && <p className="mt-1 text-xs text-destructive">The chosen message no longer comes before this step. Choose another.</p>}
      </div>
      <div>
        <Label>If it was</Label>
        <Select value={condition ?? ""} disabled={readOnly} onValueChange={(v) => onChange({ response_condition: v as ResponseCondition })}>
          <SelectTrigger className="mt-1.5" aria-label="Condition"><SelectValue placeholder="Choose a condition" /></SelectTrigger>
          <SelectContent>{(Object.keys(RESPONSE_LABELS) as ResponseCondition[]).map((c) => <SelectItem key={c} value={c}>{RESPONSE_LABELS[c]}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div>
        <Label>Wait after the message is sent</Label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" disabled={readOnly} aria-pressed={preset?.label === p.label}
              className={`rounded-full border px-2.5 py-1 text-xs disabled:opacity-50 ${preset?.label === p.label ? "border-primary bg-primary/10" : "bg-muted/50"}`}
              onClick={() => onChange({ wait_value: p.value, wait_unit: p.unit })}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Input type="number" min={0} aria-label="Wait amount" disabled={readOnly} value={value} onChange={(e) => onChange({ wait_value: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value)) })} />
          <Select value={unit} disabled={readOnly} onValueChange={(v) => onChange({ wait_unit: v as DelayUnit })}>
            <SelectTrigger aria-label="Wait unit"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="minutes">Minutes</SelectItem><SelectItem value="hours">Hours</SelectItem><SelectItem value="days">Days</SelectItem></SelectContent>
          </Select>
        </div>
      </div>
      {condition && EARLY_EXIT_CONDITIONS.includes(condition) && value > 0 && (
        <label className="flex items-start gap-2 text-xs">
          <Checkbox className="mt-0.5" disabled={readOnly} checked={!!d.early_exit} onCheckedChange={(v) => onChange({ early_exit: v === true })} />
          <span>Move to Yes as soon as it happens; the rest move to No when the wait ends.</span>
        </label>
      )}
      <p className="text-xs text-muted-foreground">Connect the Yes and No outputs to the next steps. An unconnected output ends the journey for those patients.</p>
      {journeyId && target && counts && <LiveCounts journeyId={journeyId} targetId={target.id} condition={condition} />}
    </div>
  );
}
