import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSavedAnalysis } from "@/lib/saved-analysis";

type Phase = { status: string; [key: string]: unknown };
const page = vi.hoisted(() => ({ phase: { status: "loading" } as Phase }));
let query = new URLSearchParams();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }), useParams: () => ({ repoId: "o--r" }), useSearchParams: () => query, usePathname: () => "/x" }));
vi.mock("next/image", () => ({ default: (props: Record<string, unknown>) => createElement("img", { src: String(props.src), alt: String(props.alt ?? "") }) }));
vi.mock("@/hooks/use-saved-page", () => ({ useSavedPage: () => page.phase }));
// Os ecrãs de verdade têm os seus próprios testes: aqui só se vê que recebem a análise e a cópia guardada
vi.mock("@/components/dashboard/dashboard-view", () => ({
  DashboardView: ({ analysis }: { analysis: { repository: string } }) => createElement("div", { "data-testid": "dashboard" }, `${analysis.repository} ${useSavedAnalysis()?.base}`),
}));
vi.mock("@/components/canvas/canvas-loader", () => ({
  CanvasLoader: ({ analysis, branch }: { analysis: { repository: string }; branch: string }) => createElement("div", { "data-testid": "canvas" }, `${analysis.repository} ${branch} ${useSavedAnalysis()?.base}`),
}));

import { SavedCanvasPage, SavedDashboardPage } from "./saved-pages";

const analysis = { repository: "o/r", branches: ["main", "dev"], defaultBranch: "main" };
const saved = { id: "snap-1", base: "/repositories/o--r/history/snap-1", historyHref: "/repositories/o--r/history", savedAt: "x", expiresAt: "y", commitSha: null, branch: null, dfd: null };
const props = { repository: "o/r", slug: "o--r", snapshotId: "snap-1" };
const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

beforeEach(() => { query = new URLSearchParams(); page.phase = { status: "loading" }; });

describe("SavedDashboardPage", () => {
  it("shows the real dashboard skeleton while loading", () => {
    const out = html(<SavedDashboardPage {...props} />);

    expect(out).toContain('aria-busy="true"');
    expect(out).toContain("Loading o/r");
  });

  it("shows the real dashboard, inside the saved copy, when it is ready", () => {
    page.phase = { status: "ready", analysis, saved };

    const out = html(<SavedDashboardPage {...props} />);

    expect(out).toContain('data-testid="dashboard"');
    expect(out).toContain("o/r /repositories/o--r/history/snap-1");
  });

  it("explains a failure and offers the way back to the history", () => {
    page.phase = { status: "failed", message: "This saved analysis no longer exists. It may have been deleted or expired." };

    const out = html(<SavedDashboardPage {...props} />);

    expect(out).toContain("This saved analysis did not load");
    expect(out).toContain("no longer exists");
    expect(out).toContain('href="/repositories/o--r/history"');
  });

  it("asks to associate the repository first when it is not the user's", () => {
    page.phase = { status: "not-associated" };

    const out = html(<SavedDashboardPage {...props} />);

    expect(out).toContain("Associate this repository first");
    expect(out).toContain('href="/repositories"');
  });
});

describe("SavedCanvasPage", () => {
  it("shows the real canvas skeleton while loading", () => {
    const out = html(<SavedCanvasPage {...props} />);

    expect(out).toContain('aria-busy="true"');
    expect(out).toContain("Loading the diagram");
  });

  it("shows the real full diagram page, inside the saved copy", () => {
    page.phase = { status: "ready", analysis, saved };

    const out = html(<SavedCanvasPage {...props} />);

    expect(out).toContain('data-testid="canvas"');
    expect(out).toContain("o/r main /repositories/o--r/history/snap-1");
  });

  it("keeps the branch the dashboard asked for, like the live page, and falls back to the default one", () => {
    page.phase = { status: "ready", analysis, saved };

    query = new URLSearchParams("branch=dev");
    expect(html(<SavedCanvasPage {...props} />)).toContain("o/r dev ");
    query = new URLSearchParams("branch=ghost");
    expect(html(<SavedCanvasPage {...props} />)).toContain("o/r main ");
  });

  it("explains a failure with the way back", () => {
    page.phase = { status: "failed", message: "nope" };

    const out = html(<SavedCanvasPage {...props} />);

    expect(out).toContain("This saved analysis did not load");
    expect(out).toContain('href="/repositories/o--r/history"');
  });
});
