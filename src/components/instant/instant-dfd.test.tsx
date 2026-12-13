// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import votingFiles from "@/lib/dfd/__fixtures__/voting-files.json";
import { buildOverview } from "@/lib/dfd/overview";
import { selectConfigFiles } from "@/lib/dfd/overview/select";
import { analyzeStride } from "@/stride/engine/engine";
import { findingId } from "@/stride/findings";

const overview= vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/dfd/overview/session-overview", () => ({ overviewFor: overview.get, SESSION_BACKEND: "/api/backend" }));

import { InstantDfd } from "./instant-dfd";

const files= selectConfigFiles(Object.keys(votingFiles)).map((path) => ({ path, text: (votingFiles as Record<string, string>)[path] }));
const graph= buildOverview({ owner: "dockersamples", repo: "example-voting-app", files, now: "2026-11-14T12:00:00Z" });
const data= { graph, partial: false, cached: false, fetchedAt: "2026-11-14T12:00:00Z", refreshAvailableAt: "2026-11-14T12:10:00Z" };

afterEach(() => {
  cleanup();
  overview.get.mockReset();
});

describe("InstantDfd", () => {
  it("reads the configuration without a session and draws the diagram", async () => {
    overview.get.mockResolvedValue(data);
    render(<InstantDfd repository="dockersamples/example-voting-app" />);

    expect(screen.getByText("Inferring the architecture")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("img", { name: /data flow diagram/i })).toBeTruthy());

    expect(overview.get).toHaveBeenCalledWith("dockersamples", "example-voting-app", false);
    expect(screen.getByText(/Inferred from \d+ configuration files?/)).toBeTruthy();
    expect(screen.getByText(/Source code is not read here/)).toBeTruthy();
  });

  it("offers no canvas editing and no code analysis button without a login", async () => {
    overview.get.mockResolvedValue(data);
    render(<InstantDfd repository="dockersamples/example-voting-app" />);
    await waitFor(() => expect(screen.getByRole("img", { name: /data flow diagram/i })).toBeTruthy());

    expect(screen.queryByText(/Edit DFD in Full Canvas/)).toBeNull();
    expect(screen.queryByText(/Add code-level detail/)).toBeNull();
    expect(screen.queryByText(/NEXT_PUBLIC_BACKEND_URL/)).toBeNull();
  });

  it("shows the error and tries again", async () => {
    overview.get.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(data);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<InstantDfd repository="dockersamples/example-voting-app" />);

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByText("Could not infer the diagram")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("img", { name: /data flow diagram/i })).toBeTruthy());
    expect(overview.get).toHaveBeenCalledTimes(2);
  });

  it("marks the threats on the components and opens them in the table", async () => {
    overview.get.mockResolvedValue(data);
    const strideReport= analyzeStride(graph);
    const onOpenThreats= vi.fn();
    render(<InstantDfd repository="dockersamples/example-voting-app" analysisGraph={graph} strideReport={strideReport} onOpenThreats={onOpenThreats} />);
    await waitFor(() => expect(screen.getByRole("img", { name: /data flow diagram/i })).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Open in Threat Modeling" }));
    expect(onOpenThreats).toHaveBeenCalledWith(expect.objectContaining({ label: expect.any(String), findingIds: expect.any(Array) }));
    expect(onOpenThreats.mock.calls[0][0].findingIds.length).toBeGreaterThan(0);
  });

  it("selects the component of the threat the table asks for", async () => {
    overview.get.mockResolvedValue(data);
    const strideReport= analyzeStride(graph);
    const threat= strideReport.threats.find((t) => t.component_name === "result") ?? strideReport.threats.at(-1)!;
    const props= { repository: "dockersamples/example-voting-app", strideReport };
    const view= render(<InstantDfd {...props} />);
    await waitFor(() => expect(screen.getByRole("img", { name: /data flow diagram/i })).toBeTruthy());

    view.rerender(<InstantDfd {...props} target={{ findingId: findingId(threat) }} />);
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe(threat.component_name);
  });

  it("stops saying the component is missing once another one is picked", async () => {
    overview.get.mockResolvedValue(data);
    const props= { repository: "dockersamples/example-voting-app", strideReport: analyzeStride(graph) };
    const view= render(<InstantDfd {...props} />);
    await waitFor(() => expect(screen.getByRole("img", { name: /data flow diagram/i })).toBeTruthy());

    view.rerender(<InstantDfd {...props} target={{ findingId: "nowhere" }} />);
    expect(screen.getByText(/is not in this overview/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Select result process/ }));
    expect(screen.queryByText(/is not in this overview/)).toBeNull();
  });

  it("says when the code was part of the analysis", async () => {
    overview.get.mockResolvedValue(data);
    render(<InstantDfd repository="dockersamples/example-voting-app" analysisGraph={graph} strideReport={{ ...analyzeStride(graph), scope: "code" }} />);
    await waitFor(() => expect(screen.getByText(/Combined with the code analysis/)).toBeTruthy());
  });

  it("says so when the configuration has no component to draw", async () => {
    overview.get.mockResolvedValue({ ...data, graph: { ...graph, nodes: [], edges: [] } });
    render(<InstantDfd repository="acme/empty" />);

    await waitFor(() => expect(screen.getByText("There is nothing to show for this repository yet.")).toBeTruthy());
  });
});
