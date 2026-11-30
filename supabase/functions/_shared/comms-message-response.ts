// The Message Response step's decision. Pure, so every branch is unit-tested.
import { conditionMet, DELAY_UNIT_MS, EARLY_EXIT_CONDITIONS, type JourneyNodeData } from "./comms-journey-graph.ts";

/** While "move to Yes as soon as it happens" is on, look again this often. */
export const RECHECK_MS = 5 * 60_000;

export interface TargetMessage { status: string | null; delivery_status: string | null; sent_at: string }

export type ResponseDecision = { action: "branch"; handle: "yes" | "no" } | { action: "wait"; until: Date };

/**
 * @param message the log row of the message being looked at, or null if it was never sent
 * @param replied whether the patient wrote back after that message
 * A message with no log (or one skipped for an opted-out or excluded patient) takes "no" at once,
 * so nobody waits for ever on something that will not happen.
 */
export function decideResponse(data: JourneyNodeData, message: TargetMessage | null, replied: boolean, now: Date): ResponseDecision {
  const condition = data.response_condition;
  if (!condition || !message || String(message.status).toLowerCase() === "skipped") return { action: "branch", handle: "no" };
  const wait = Math.max(0, Number(data.wait_value ?? 0)) * DELAY_UNIT_MS[data.wait_unit ?? "hours"];
  const due = new Date(Date.parse(message.sent_at) + wait);
  const met = conditionMet(condition, message, replied);
  if (now.getTime() < due.getTime()) {
    if (data.early_exit && EARLY_EXIT_CONDITIONS.includes(condition)) {
      if (met) return { action: "branch", handle: "yes" };
      return { action: "wait", until: new Date(Math.min(due.getTime(), now.getTime() + RECHECK_MS)) };
    }
    return { action: "wait", until: due };
  }
  return { action: "branch", handle: met ? "yes" : "no" };
}
