import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MetaAdPanel, type MetaPanelContext } from "./MetaAdPanel";
import type { JourneyNode } from "@/lib/comms/journeyGraph";

const adSet = { id: "s1", name: "Skin offers", status: "active", start_at: null, end_at: null, campaign_name: "Winter", audience_name: "Old list", audience_row_count: 120 };
const node = (data: JourneyNode["data"]): JourneyNode => ({ id: "ad", type: "meta_ad", position: { x: 0, y: 0 }, data });
const context = (over: Partial<MetaPanelContext> = {}): MetaPanelContext => ({
  adSets: [adSet], links: {}, sharing: {}, error: null, journey: { budget_cap: null }, nodes: [], ...over,
});
const show = (n: JourneyNode, meta: MetaPanelContext, onChange = vi.fn()) => {
  render(<MemoryRouter><MetaAdPanel node={n} readOnly={false} onChange={onChange} meta={meta} /></MemoryRouter>);
  return onChange;
};

describe("MetaAdPanel", () => {
  it("names the audience that will be replaced and records the confirmation", () => {
    const onChange = show(node({ ad_set_id: "s1" }), context());
    expect(screen.getByText(/will replace “Old list” \(120 contacts\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledWith({ audience_replace_confirmed: true });
  });

  it("explains a share budget that cannot be applied", () => {
    show(node({ ad_set_id: "s1", budget_mode: "share", budget_share_pct: 50 }), context());
    expect(screen.getByText("Set a Budget Cap on the journey first.")).toBeInTheDocument();
  });

  it("shows a linked step's count, locks the ad set and offers apply only when allowed", () => {
    const link = { node_id: "ad", ad_set_id: "s1", pushed_count: 3, applied_at: null, applied_start_at: null, applied_end_at: null, applied_budget: null, applied_budget_type: null, spend_amount: null, last_error: "Meta said no", paused_by_journey: false };
    const data = { ad_set_id: "s1", budget_mode: "custom" as const, budget_custom_amount: 500 };
    show(node(data), context({ links: { ad: link } }));
    expect(screen.getByText(/3 patients added/)).toBeInTheDocument();
    expect(screen.getByText("Meta: Meta said no")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Ad set" })).toBeDisabled();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /apply to meta now/i })).not.toBeInTheDocument();
  });

  it("points to the ad sets page when none is ready", () => {
    show(node({}), context({ adSets: [] }));
    expect(screen.getByText(/No ad sets are ready/)).toBeInTheDocument();
  });
});
