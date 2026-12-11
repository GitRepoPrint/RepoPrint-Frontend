// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasToolbar } from "./canvas-toolbar";

const show = (props: { dirty?: boolean; onSave?: () => void } = {}) =>
  render(<CanvasToolbar repository="o/r" branch="main" dirty={props.dirty ?? false} onBack={() => {}} onSave={props.onSave ?? (() => {})} onExport={() => {}} />);

afterEach(cleanup);

describe("CanvasToolbar", () => {
  it("uses the dashboard's pieces: back button, branch, and the save and export buttons", () => {
    const { container } = show();
    for (const piece of [".dashboard-back-button", ".branch-button", ".scan-now", ".export-report"]) expect(container.querySelector(piece), piece).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Data Flow Diagram/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to overview" })).toBeTruthy();
    expect(screen.getByText("o/r")).toBeTruthy();
    expect(screen.getByText("main")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Export SVG/ })).toBeTruthy();
  });

  it("says next to the save button whether there is anything to save, like the scan time on the dashboard", () => {
    show();
    expect(screen.getByRole("status").textContent).toBe("All changes saved");
    cleanup();

    const onSave = vi.fn();
    show({ dirty: true, onSave });
    expect(screen.getByRole("status").textContent).toBe("Unsaved changes");
    fireEvent.click(screen.getByRole("button", { name: /Save Diagram/ }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
