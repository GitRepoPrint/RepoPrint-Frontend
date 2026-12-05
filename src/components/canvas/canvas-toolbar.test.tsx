import { ReactFlowProvider } from "@xyflow/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CanvasToolbar } from "./canvas-toolbar";

const render = (saved?: boolean) =>
  renderToStaticMarkup(
    <ReactFlowProvider>
      <CanvasToolbar repository="o/r" branch="main" dirty={false} saved={saved} onBack={() => {}} onLayout={() => {}} onSave={() => {}} onExport={() => {}} />
    </ReactFlowProvider>,
  );

describe("CanvasToolbar", () => {
  it("is the live canvas by default", () => {
    const out = render();

    expect(out).toContain("LIVE CANVAS");
    expect(out).not.toContain("SAVED COPY");
    expect(out).toContain("Data Flow Diagram");
    expect(out).toContain("Auto Layout");
    expect(out).toContain("Save Diagram");
    expect(out).toContain("Export SVG");
  });

  it("says SAVED COPY, and keeps every other control, when the diagram is a saved analysis", () => {
    const out = render(true);

    expect(out).toContain("SAVED COPY");
    expect(out).not.toContain("LIVE CANVAS");
    expect(out).toContain("Data Flow Diagram");
    expect(out).toContain("Auto Layout");
    expect(out).toContain("Save Diagram");
    expect(out).toContain("Export SVG");
  });
});
