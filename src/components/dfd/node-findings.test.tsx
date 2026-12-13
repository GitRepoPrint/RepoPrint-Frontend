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
  it("lists every finding as a table row with its framework and severity, and counts them", () => {
    render(<NodeFindings findings={[finding(1, "high"), finding(2, "medium"), finding(3, "low")]} />);
    expect(rows()).toHaveLength(3);
    expect(screen.getByRole("heading", { name: /Findings\s*3/ })).toBeTruthy();
    expect(within(rows()[0]).getAllByText("High").length).toBeGreaterThan(0);
    expect(within(rows()[0]).getByText("STRIDE")).toBeTruthy();
    expect(screen.getByText("Showing 1–3 of 3")).toBeTruthy();
  });

  it("filters by STRIDE or LINDDUN, with their counts, and has no severity filter", () => {
    render(<NodeFindings findings={[finding(1, "high"), finding(2, undefined, "LINDDUN"), finding(3, "low")]} />);
    expect(screen.queryByRole("radiogroup", { name: "Filter by severity" })).toBeNull();
    const group = screen.getByRole("radiogroup", { name: "Filter by framework" });
    expect(within(group).getByRole("radio", { name: "STRIDE 2" })).toBeTruthy();
    fireEvent.click(within(group).getByRole("radio", { name: "LINDDUN 1" }));
    expect(titles()).toEqual(["Finding 2"]);
    expect(screen.getByText("Showing 1–1 of 1 (filtered from 3)")).toBeTruthy();
  });

  it("goes back to all when the active filter is clicked again, and cannot pick a framework with nothing", () => {
    render(<NodeFindings findings={[finding(1, "high"), finding(2, "low")]} />);
    const group = screen.getByRole("radiogroup", { name: "Filter by framework" });
    expect(within(group).getByRole("radio", { name: "LINDDUN 0" }).hasAttribute("disabled")).toBe(true);
    const stride = within(group).getByRole("radio", { name: "STRIDE 2" });
    fireEvent.click(stride);
    fireEvent.click(stride);
    expect(rows()).toHaveLength(2);
    expect(within(group).getByRole("radio", { name: "All 2" }).getAttribute("aria-checked")).toBe("true");
  });

  it("says whether a LINDDUN card was detected or needs review", () => {
    const review = { ...finding(2, undefined, "LINDDUN"), id: "linddun-review-I3|process:api" };
    render(<NodeFindings findings={[finding(1, undefined, "LINDDUN"), review]} />);
    expect(within(rows()[0]).getAllByText("Detected").length).toBeGreaterThan(0);
    expect(within(rows()[1]).getAllByText("Needs review").length).toBeGreaterThan(0);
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
    const many = Array.from({ length: FINDINGS_PER_PAGE + 3 }, (_, i) => finding(i + 1, "high", i === 0 ? "LINDDUN" : "STRIDE"));
    render(<NodeFindings findings={many} />);
    expect(rows()).toHaveLength(FINDINGS_PER_PAGE);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(rows()).toHaveLength(3);
    expect(screen.getByText(`Showing ${FINDINGS_PER_PAGE + 1}–${FINDINGS_PER_PAGE + 3} of ${FINDINGS_PER_PAGE + 3}`)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Filter by framework" })).getByRole("radio", { name: /LINDDUN/ }));
    expect(screen.getByText("Showing 1–1 of 1 (filtered from 11)".replace("11", String(FINDINGS_PER_PAGE + 3)))).toBeTruthy();
  });
});
