// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SavedRepository } from "@/lib/api/types";

const mocks = vi.hoisted(() => ({ threatStage: vi.fn(), updateAnalysis: vi.fn() }));
const repositories: SavedRepository[] = [{
  id: "a", name: "octo/a", isPrivate: false, defaultBranch: "main", addedAt: "2026-12-01T00:00:00Z",
  analysis: { stages: { git: "completed", dfd: "completed", stride_linddun: "pending" }, lastAnalysisAt: null },
}];

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ notify: vi.fn() }) }));
vi.mock("@/hooks/use-repositories", () => ({
  useRepositories: () => ({ state: { status: "ready", repositories }, add: vi.fn(), retry: vi.fn(), updateAnalysis: mocks.updateAnalysis }),
}));
vi.mock("@/hooks/use-threat-stage", () => ({ useThreatStage: mocks.threatStage }));
// O resumo animado no topo usa APIs do navegador que o jsdom não tem, e não é o que se testa aqui
vi.mock("@/components/repositories/repository-health", () => ({ RepositoryHealth: () => null }));

import { RepositoriesView } from "./repositories-view";

describe("RepositoriesView", () => {
  it("entrega a lista à etapa Stride-Linddun, com a forma de atualizar cada linha", () => {
    render(<RepositoriesView />);

    expect(screen.getByText("octo/a")).toBeTruthy();
    expect(mocks.threatStage).toHaveBeenCalledWith(repositories, mocks.updateAnalysis);
  });
});
