import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CanvasData, JourneyNode } from "@/lib/comms/journeyGraph";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { MessageResponsePanel } from "./MessageResponsePanel";

const step = (id: string, type: JourneyNode["type"], data: JourneyNode["data"] = {}): JourneyNode => ({ id, type, position: { x: 0, y: 0 }, data });
const response = step("r", "message_response", { response_condition: "read", wait_value: 1, wait_unit: "hours" });
const connected: CanvasData = {
  nodes: [step("entry", "entry"), step("m", "message", { label: "Birthday wish" }), response],
  edges: [{ id: "1", source: "entry", target: "m" }, { id: "2", source: "m", target: "r" }],
};
const show = (node: JourneyNode, canvas: CanvasData) => {
  const onChange = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><MessageResponsePanel node={node} canvas={canvas} readOnly={false} onChange={onChange} /></QueryClientProvider>);
  return onChange;
};

describe("MessageResponsePanel", () => {
  it("picks the earlier message and sets a preset wait", () => {
    const onChange = show(response, connected);
    expect(screen.getByRole("combobox", { name: "Message to check" })).toHaveTextContent("Birthday wish");
    fireEvent.click(screen.getByRole("button", { name: "24 hours" }));
    expect(onChange).toHaveBeenCalledWith({ wait_value: 24, wait_unit: "hours" });
  });

  it("offers early exit only for conditions that can happen during the wait", () => {
    show(response, connected);
    expect(screen.getByRole("checkbox")).toBeInTheDocument();
  });

  it("hides early exit for Not read and asks for a message when none comes before", () => {
    show(step("r", "message_response", { response_condition: "not_read", wait_value: 1 }), { nodes: [step("r", "message_response")], edges: [] });
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText("Connect a Message step before this one.")).toBeInTheDocument();
  });
});
