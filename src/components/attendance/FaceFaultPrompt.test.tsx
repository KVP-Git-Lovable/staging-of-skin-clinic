import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FaceFaultPrompt } from "./FaceFaultPrompt";

describe("the way on after the app breaks during face verification", () => {
  const handlers = () => ({ onTryAgain: vi.fn(), onContinue: vi.fn() });

  it("shows nothing when nothing went wrong", () => {
    const { container } = render(<FaceFaultPrompt fault={null} busy={false} {...handlers()} />);
    expect(container.firstChild).toBeNull();
  });

  it("explains a service fault and offers both ways on", () => {
    const h = handlers();
    render(<FaceFaultPrompt fault={{ kind: "check_in", reason: "service", path: "p.jpg" }} busy={false} {...h} />);
    expect(screen.getByText(/Face verification ran into a problem/)).toBeTruthy();
    expect(screen.getByText(/flagged for your manager to review/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("face-fault-retry"));
    fireEvent.click(screen.getByTestId("face-fault-continue"));
    expect(h.onTryAgain).toHaveBeenCalledTimes(1);
    expect(h.onContinue).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("face-fault-continue").textContent).toContain("Start my day without face verification");
  });

  it("says so when the selfie could not be uploaded, and words ending the day correctly", () => {
    render(<FaceFaultPrompt fault={{ kind: "check_out", reason: "upload", path: null }} busy={false} {...handlers()} />);
    expect(screen.getByText(/selfie could not be uploaded/)).toBeTruthy();
    expect(screen.getByTestId("face-fault-continue").textContent).toContain("End my day without face verification");
  });

  it("is switched off while a check-in is being saved", () => {
    render(<FaceFaultPrompt fault={{ kind: "check_in", reason: "service", path: null }} busy {...handlers()} />);
    expect((screen.getByTestId("face-fault-retry") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("face-fault-continue") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("how the check-in uses it", () => {
  const hook = readFileSync("src/hooks/useMyAttendanceDay.ts", "utf8");
  it("offers the way on after ONE failed check, for a broken service or a failed upload", () => {
    expect(hook).toContain("if (config.require_selfie && !skipFace && isFaceServiceFault(result)) {");
    expect(hook).toContain('setFault({ kind, reason: "service", path });');
    expect(hook).toContain('setFault({ kind, reason: "upload", path: null });');
  });
  it("records a check-in without face verification as bypassed and skips the face call", () => {
    expect(hook).toContain("const verdict = skipFace ? unverifiedVerdict() :");
    expect(hook).toContain("if (path && !skipFace) try {");
  });
  it("keeps the selfie that did upload, and shows the prompt on the attendance page", () => {
    expect(hook).toContain("void submit(null, f.kind, true, f.path);");
    expect(readFileSync("src/pages/Attendance.tsx", "utf8")).toContain("<FaceFaultPrompt");
  });
});
