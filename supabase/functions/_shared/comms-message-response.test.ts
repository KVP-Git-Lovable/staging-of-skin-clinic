import { assertEquals } from "jsr:@std/assert@1";
import { decideResponse, RECHECK_MS } from "./comms-message-response.ts";
import { conditionMet, failureBranchFollows, parseCanvas, responseTarget, upstreamMessageNodes, validateCanvas, type JourneyNodeData } from "./comms-journey-graph.ts";

const sent = { status: "sent", delivery_status: null, sent_at: "2026-12-01T04:30:00Z" };
const at = (iso: string) => new Date(iso);
const data = (over: Partial<JourneyNodeData>): JourneyNodeData => ({ response_condition: "read", wait_value: 1, wait_unit: "hours", ...over });

Deno.test("conditions follow the furthest delivery state", () => {
  const read = { ...sent, status: "delivered", delivery_status: "read" };
  assertEquals(conditionMet("delivered", read, false), true);
  assertEquals(conditionMet("not_read", read, false), false);
  assertEquals(conditionMet("failed", { ...sent, delivery_status: "undelivered" }, false), true);
  assertEquals(conditionMet("replied", sent, true), true);
  assertEquals(conditionMet("not_replied", sent, true), false);
});

Deno.test("waits until the time has passed, counted from when the message was sent", () => {
  assertEquals(decideResponse(data({}), { ...sent, delivery_status: "read" }, false, at("2026-12-01T05:00:00Z")), { action: "wait", until: at("2026-12-01T05:30:00Z") });
  assertEquals(decideResponse(data({}), { ...sent, delivery_status: "read" }, false, at("2026-12-01T05:31:00Z")), { action: "branch", handle: "yes" });
  assertEquals(decideResponse(data({}), sent, false, at("2026-12-01T05:31:00Z")), { action: "branch", handle: "no" });
});

Deno.test("early exit moves to yes as soon as it happens, otherwise looks again shortly", () => {
  const early = data({ early_exit: true, wait_value: 24 });
  const now = at("2026-12-01T05:00:00Z");
  assertEquals(decideResponse(early, { ...sent, delivery_status: "read" }, false, now), { action: "branch", handle: "yes" });
  assertEquals(decideResponse(early, sent, false, now), { action: "wait", until: new Date(now.getTime() + RECHECK_MS) });
  // "not read" cannot be decided early.
  assertEquals(decideResponse(data({ response_condition: "not_read", early_exit: true }), sent, false, now).action, "wait");
});

Deno.test("a message that was never sent, or skipped, takes No at once", () => {
  assertEquals(decideResponse(data({}), null, false, at("2026-12-01T05:00:00Z")), { action: "branch", handle: "no" });
  assertEquals(decideResponse(data({ response_condition: "not_read" }), { ...sent, status: "skipped" }, false, at("2026-12-09T00:00:00Z")), { action: "branch", handle: "no" });
});

Deno.test("immediately (no wait) decides straight away", () => {
  assertEquals(decideResponse(data({ response_condition: "delivered", wait_value: 0 }), { ...sent, delivery_status: "delivered" }, false, at("2026-12-01T04:30:01Z")), { action: "branch", handle: "yes" });
});

const n = (id: string, type: string, d: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, data: d });
const e = (source: string, target: string, sourceHandle?: string) => ({ id: `${source}-${target}`, source, target, sourceHandle });
const canvas = (condition: string, over: Record<string, unknown> = {}) => parseCanvas({
  nodes: [n("entry", "entry"), n("m1", "message", { template_id: "t" }), n("m2", "message", { template_id: "t" }), n("r", "message_response", { response_condition: condition, ...over }), n("x", "exit")],
  edges: [e("entry", "m1"), e("m1", "m2"), e("m2", "r"), e("r", "x", "yes")],
});

Deno.test("the step looks at the nearest earlier message unless another earlier one is chosen", () => {
  const c = canvas("read");
  assertEquals(upstreamMessageNodes(c, "r").map((m) => m.id), ["m2", "m1"]);
  assertEquals(responseTarget(c, c.nodes[3])?.id, "m2");
  assertEquals(responseTarget(canvas("read", { target_node_id: "m1" }), canvas("read", { target_node_id: "m1" }).nodes[3])?.id, "m1");
  const gone = canvas("read", { target_node_id: "deleted" });
  assertEquals(responseTarget(gone, gone.nodes[3]), undefined);
  assertEquals(validateCanvas(gone).some((x) => x.includes("comes before it")), true);
  assertEquals(validateCanvas(c), []);
});

Deno.test("a failed send moves on only when the very next step asks about that failure", () => {
  assertEquals(failureBranchFollows(canvas("failed"), "m2"), true);
  assertEquals(failureBranchFollows(canvas("not_delivered"), "m2"), true);
  assertEquals(failureBranchFollows(canvas("read"), "m2"), false);
  assertEquals(failureBranchFollows(canvas("failed"), "m1"), false);
  assertEquals(failureBranchFollows(canvas("failed", { target_node_id: "m1" }), "m2"), false);
});
