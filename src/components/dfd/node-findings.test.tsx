// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Finding, Framework, Severity } from "@/lib/api/types";
import { FINDINGS_PER_PAGE, NodeFindings } from "./node-findings";

const finding = (id: number, severity: Severity | undefined, framework: Framework = "STRIDE", title = `Finding ${id}`): Finding => ({
  id: `f-${id}`, framework, category: framework === "STRIDE" ? "Spoofing" : "Linking", severity, component: "backend",
  file: `app/file-${id}.ts`, location: "", title, impact: "", impactDetail: "", topic: "", mitigation: "", regulatoryTags: [], ref: `R-${id}`,
});

const rows = () => screen.getAllByRole("row").slice(1); // sem o cabeçalho
const titles = () => rows().map((row) => within(row).getAllByRole("cell")[1].querySelector("div")?.textContent);

afterEach(cleanup);

describe("NodeFindings", () => {
  it("lists every finding as a table row with its severity, and counts them", () => {
    render(<NodeFindings findings={[finding(1, "high"), finding(2, "medium"), finding(3, "low")]} />);
    expect(rows()).toHaveLength(3);
    expect(screen.getByRole("heading", { name: /Findings\s*3/ })).toBeTruthy();
    expect(within(rows()[0]).getByText("High")).toBeTruthy();
    expect(screen.getByText("Showing 1–3 of 3")).toBeTruthy();
  });

  it("offers only the severities present, with their counts, and filters by one", () => {
    render(<NodeFindings findings={[finding(1, "high"), finding(2, "high"), finding(3, "low")]} />);
    const group = screen.getByRole("radiogroup", { name: "Filter by severity" });
    expect(within(group).queryByText("Medium")).toBeNull();
    fireEvent.click(within(group).getByRole("radio", { name: /Low/ }));
    expect(titles()).toEqual(["Finding 3"]);
    expect(screen.getByText("Showing 1–1 of 1 (filtered from 3)")).toBeTruthy();
  });

  it("goes back to all severities when the active filter is clicked again", () => {
    render(<NodeFindings findings={[finding(1, "high"), finding(2, "low")]} />);
    const group = screen.getByRole("radiogroup", { name: "Filter by severity" });
    const low = within(group).getByRole("radio", { name: /Low/ });
    fireEvent.click(low);
    fireEvent.click(low);
    expect(rows()).toHaveLength(2);
    expect(within(group).getByRole("radio", { name: "All" }).getAttribute("aria-checked")).toBe("true");
  });

  it("shows the framework filter only when both frameworks are present", () => {
    const { unmount } = render(<NodeFindings findings={[finding(1, "high"), finding(2, "low")]} />);
    expect(screen.queryByRole("radiogroup", { name: "Filter by framework" })).toBeNull();
    unmount();
    render(<NodeFindings findings={[finding(1, "high"), finding(2, "low", "LINDDUN")]} />);
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Filter by framework" })).getByRole("radio", { name: "LINDDUN" }));
    expect(titles()).toEqual(["Finding 2"]);
  });

  it("searches title, category and file, and offers to clear the filters when nothing matches", () => {
    render(<NodeFindings findings={[finding(1, "high", "STRIDE", "Weak session identifiers"), finding(2, "low")]} />);
    const search = screen.getByRole("searchbox", { name: "Search findings of this component" });
    fireEvent.change(search, { target: { value: "session" } });
    expect(titles()).toEqual(["Weak session identifiers"]);
    fireEvent.change(search, { target: { value: "file-2.ts" } });
    expect(titles()).toEqual(["Finding 2"]);
    fireEvent.change(search, { target: { value: "nothing like this" } });
    expect(screen.getByText("No findings match these filters.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(rows()).toHaveLength(2);
  });

  it("pages long lists and goes back to the first page when a filter changes", () => {
    const many = Array.from({ length: FINDINGS_PER_PAGE + 3 }, (_, i) => finding(i + 1, i === 0 ? "low" : "high"));
    render(<NodeFindings findings={many} />);
    expect(rows()).toHaveLength(FINDINGS_PER_PAGE);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(rows()).toHaveLength(3);
    expect(screen.getByText(`Showing ${FINDINGS_PER_PAGE + 1}–${FINDINGS_PER_PAGE + 3} of ${FINDINGS_PER_PAGE + 3}`)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Filter by severity" })).getByRole("radio", { name: /High/ }));
    expect(screen.getByText(`Showing 1–${FINDINGS_PER_PAGE} of ${FINDINGS_PER_PAGE + 2} (filtered from ${FINDINGS_PER_PAGE + 3})`)).toBeTruthy();
  });
});
