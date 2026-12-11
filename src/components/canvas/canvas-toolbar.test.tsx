// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CanvasToolbar } from "./canvas-toolbar";

const show = (props: { dirty?: boolean; saved?: boolean; onSave?: () => void } = {}) =>
  render(
    <TooltipProvider>
      <CanvasToolbar repository="o/r" branch="main" dirty={props.dirty ?? false} saved={props.saved} onBack={() => {}} onSave={props.onSave ?? (() => {})} onExport={() => {}} />
    </TooltipProvider>,
  );

afterEach(cleanup);

describe("CanvasToolbar", () => {
  it("says where you are: the diagram, the repository and the branch", () => {
    show();
    expect(screen.getByRole("heading", { name: "Data flow diagram" })).toBeTruthy();
    expect(screen.getByText("o/r")).toBeTruthy();
    expect(screen.getByText("main")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to overview" })).toBeTruthy();
    expect(screen.queryByText("Saved copy")).toBeNull();
  });

  it("marks a saved analysis, and keeps every other control", () => {
    show({ saved: true });
    expect(screen.getByText("Saved copy")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Export SVG/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Saved/ })).toBeTruthy();
  });

  it("only offers to save when there is something to save", () => {
    const onSave = vi.fn();
    show({ onSave });
    const saved = screen.getByRole("button", { name: /Saved/ }) as HTMLButtonElement;
    expect(saved.disabled).toBe(true);
    cleanup();

    show({ dirty: true, onSave });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
