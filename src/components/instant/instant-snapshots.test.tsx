process.env.TZ= "UTC";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { InstantReportDocument } from "@/components/report/instant-report-document";
import type { InstantReport as Report } from "@/lib/api/types";
import { Dialog } from "@/components/ui/dialog";
import { StatusRules } from "./activity-card";
import { InstantReport } from "./instant-report";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("@/lib/auth/auth-provider", () => ({ useAuth: () => ({ authenticated: false }) }));
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }),
}));

const report: Report= {
  repository: "pallets/click",
  branch: "main",
  analyzedAt: "2026-11-15T10:30:00Z",
  commitsPerMonth: 10,
  prMergeHours: null,
  activity: {
    fetchedAt: "2026-11-15T10:30:00Z",
    refreshAvailableAt: "2026-11-15T10:40:00Z",
    cached: false,
    status: "active",
    commitsLast90d: 31,
    lastCommitAt: "2026-11-14T09:30:00Z",
    facts: { stars: 15000, forks: 1400, license: "BSD 3-Clause License", createdAt: "2014-04-24T10:00:00Z", openIssuesAndPrs: 180 },
    requests: [{ method: "GET", path: "/repos/pallets/click", query: {}, status: 200, why: "Repository details" }],
  },
};

describe("instant analysis markup", () => {
  const page= renderToStaticMarkup(<InstantReport report={report} />);
  const printed= renderToStaticMarkup(<InstantReportDocument report={report} />);

  it("keeps the whole layout, with N/A where the code would be analyzed", () => {
    expect(page).toMatchSnapshot();
    expect(page).not.toContain("SHA");
    expect(page.match(/N\/A <small>Findings<\/small>/g)?.length).toBe(2);
    expect(page).toContain("SECURITY THREATS - STRIDE");
    expect(page).toContain("PRIVACY THREATS - LINDDUN");
    expect(page).toContain("REPOSITORY ACTIVITY");
    expect(page).toContain("Architecture preview");
    expect(page).not.toContain("SEMI-AUTOMATED DFD");
    expect(page).not.toContain("DFD · PREVIEW");
    expect(page).toContain("N/A FINDINGS");
    expect(page).not.toContain("Code Owners");
    expect(page).not.toContain("Grade");
    expect(page.match(/Not available/g)?.length).toBe(1);
    expect(page).toContain("Inferring the architecture");
    expect(page).not.toContain("there is no diagram to show");
  });

  it("shows the activity status, the commit count and the repository facts", () => {
    expect(page).toContain('<div class="report-kpi-value">Active</div>');
    expect(page).toContain('<strong class="activity-count">31</strong> commits in the last 90 days');
    expect(page).toContain("Last commit <strong>14 Nov 2026</strong>");
    for (const text of ["15000", "1400", "BSD 3-Clause License", "24 Apr 2014", "180", "Open issues and PRs"]) expect(page).toContain(text);
  });

  it("turns the export off while the analyses are still running", () => {
    const button= (waiting: boolean) => renderToStaticMarkup(<InstantReport report={report} exportWaiting={waiting} />).match(/<button[^>]*title="The report[^>]*>|<button[^>]*class="button button-outline"[^>]*>/)![0];

    expect(button(true)).toContain('disabled=""');
    expect(button(true)).toContain('aria-busy="true"');
    expect(button(false)).not.toContain("disabled");
  });

  it("offers the explanation of the statuses behind an info button", () => {
    expect(page).toContain('aria-label="What the activity statuses mean"');
    const modal= renderToStaticMarkup(<Dialog open><StatusRules /></Dialog>);

    expect(modal).toContain("Based on the commits on the default branch in the last 90 days. Merge commits and bot commits are counted.");
    for (const text of ["Archived", "Stopped", "Low activity", "Active", "Very active", "1 to 10 commits.", "11 to 80 commits.", "81 or more commits."]) expect(modal).toContain(text);
    expect(modal).not.toMatch(/[\u2013\u2014]/);
  });

  it("has no request log, not even in development", () => {
    expect(page).not.toContain("DEVELOPMENT ONLY");
    vi.stubEnv("NODE_ENV", "development");
    try {
      const dev= renderToStaticMarkup(<InstantReport report={report} />);

      expect(dev).not.toContain("DEVELOPMENT ONLY");
      expect(dev).not.toContain("request to GitHub");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("has no GIT DATA box", () => {
    for (const text of ["GIT DATA", "How these numbers are measured", "data-notes"]) expect(page).not.toContain(text);
    expect(printed).not.toContain("Methodology");
  });

  it("has no mock content", () => {
    for (const text of ["a3f89c1", "92%", "Auth Gateway", "Spoofing", "Payment Engine", "Linking"]) {
      expect(page).not.toContain(text);
      expect(printed).not.toContain(text);
    }
  });

  it("prints Not available in every section that needs the code", () => {
    expect(printed).toMatchSnapshot();
    expect(printed.match(/>Not available</g)?.length).toBeGreaterThanOrEqual(7);
    expect(printed).not.toContain("Code Owners");
    expect(printed).toContain("<dd>Not available</dd>");
  });
});
