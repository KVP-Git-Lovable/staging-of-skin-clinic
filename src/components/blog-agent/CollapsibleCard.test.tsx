import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CollapsibleCard from "./CollapsibleCard";
import SectionSaveBar, { saveStatus } from "./SectionSaveBar";
import type { BlogAgentApi } from "./store";

const sync = (over: Partial<BlogAgentApi["sync"]> = {}) =>
  ({ phase: "saved", offline: false, pending: 0, lastSavedAt: "10:30", error: "", conflicts: [], resolveConflict: vi.fn(), syncNow: vi.fn(async () => undefined), ...over }) as unknown as BlogAgentApi["sync"];
const apiOf = (s: BlogAgentApi["sync"]) => ({ sync: s }) as unknown as BlogAgentApi;

describe("CollapsibleCard", () => {
  it("starts closed and opens and closes with the triangle", () => {
    render(<CollapsibleCard testId="c" title="Spending" description="About money" api={apiOf(sync())}><p>the fields</p></CollapsibleCard>);
    expect(screen.queryByText("the fields")).toBeNull();
    expect(screen.getByText("About money")).toBeTruthy();
    fireEvent.click(screen.getByTestId("c-toggle"));
    expect(screen.getByText("the fields")).toBeTruthy();
    expect(screen.getByTestId("section-save")).toBeTruthy();
    fireEvent.click(screen.getByTestId("c-toggle"));
    expect(screen.queryByText("the fields")).toBeNull();
  });

  it("shows a chip while closed and something is not saved, and none when saved", () => {
    const { rerender } = render(<CollapsibleCard testId="c" title="T" api={apiOf(sync({ phase: "unsaved", pending: 2 }))}><p>x</p></CollapsibleCard>);
    expect(screen.getByTestId("c-chip").textContent).toBe("Saving soon…");
    rerender(<CollapsibleCard testId="c" title="T" api={apiOf(sync())}><p>x</p></CollapsibleCard>);
    expect(screen.queryByTestId("c-chip")).toBeNull();
  });

  it("uses its own chip for a card with its own Save button", () => {
    render(<CollapsibleCard testId="a" title="Advanced" chip="Not saved"><p>x</p></CollapsibleCard>);
    expect(screen.getByTestId("a-chip").textContent).toBe("Not saved");
  });
});

describe("SectionSaveBar", () => {
  it("says when it was saved and saves on click", async () => {
    const s = sync();
    render(<SectionSaveBar sync={s} />);
    expect(screen.getByTestId("section-save-status").textContent).toContain("Saved at 10:30");
    fireEvent.click(screen.getByTestId("section-save-button"));
    await waitFor(() => expect(s.syncNow).toHaveBeenCalledTimes(1));
  });

  it("describes the other states in plain words", () => {
    expect(saveStatus({ phase: "unsaved", pending: 2, lastSavedAt: "", error: "" }).text).toBe("Saving soon… (2 changes not saved yet)");
    expect(saveStatus({ phase: "error", pending: 1, lastSavedAt: "", error: "no permission" }).text).toContain("Not saved: no permission");
    expect(saveStatus({ phase: "offline", pending: 1, lastSavedAt: "", error: "" }).chip).toBe("Offline");
    expect(saveStatus({ phase: "saving", pending: 1, lastSavedAt: "", error: "" }).text).toBe("Saving…");
  });

  it("disables Save while saving", () => {
    render(<SectionSaveBar sync={sync({ phase: "saving", pending: 1 })} />);
    expect((screen.getByTestId("section-save-button") as HTMLButtonElement).disabled).toBe(true);
  });
});
