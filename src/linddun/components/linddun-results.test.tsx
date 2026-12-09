import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findings as demoFindings } from "@/lib/api/mock/findings";
import { mockAnalysis } from "@/lib/api/mock/analysis";
import { analyzeLinddun, repositoryLinddunFindings, threatKey } from "@/linddun";
import type { LinddunReport } from "@/linddun";
import { webApp } from "@/linddun/engine/fixture";
import { LinddunResults } from "./linddun-results";
import { ThreatsTab } from "@/components/dashboard/threats-tab";

// Um repositório real nunca pode mostrar as ameaças LINDDUN de demonstração: nem a carregar, nem com erro, nem sem ameaças.
const DEMO_TITLES = demoFindings.filter((f) => f.framework === "LINDDUN").map((f) => f.title);
const noop = () => undefined;

const render = (report: LinddunReport | null) => {
  const html = renderToStaticMarkup(
    <ThreatsTab analysis={{ ...mockAnalysis, repository: "o/r", source: "git", findings: repositoryLinddunFindings(report) }} linddunReport={report} onTriage={noop} onUndoTriage={noop} />,
  );
  for (const title of DEMO_TITLES) expect(html).not.toContain(title);
  return html;
};

describe("LINDDUN de um repositório real", () => {
  it("sem relatório diz que a análise não está disponível", () => {
    expect(repositoryLinddunFindings(null)).toEqual([]);
    expect(render(null)).toContain("LINDDUN privacy analysis is not available");
  });

  it("sem ameaças nem pistas diz que nada foi detetado, e não lista as cartas sem pistas", () => {
    const html = render(analyzeLinddun(webApp("GET /")));
    expect(html).toContain("No privacy threats detected automatically");
    expect(html).not.toContain("[L2]");
    expect(html).not.toContain("Needs review</span>");
  });

  it("as cartas com pistas entram na tabela, ao lado das ameaças, marcadas para rever", () => {
    const html = renderToStaticMarkup(<LinddunResults report={analyzeLinddun(webApp("POST /users"))} onTriage={noop} />);
    expect(html).not.toContain("need review (evidence found)");
    expect(html.match(/threat-report-status detected/g)).toHaveLength(3);
    expect(html.match(/threat-report-status review/g)).toHaveLength(2); // 5 por página: as 3 detetadas vêm primeiro
    expect(html).toContain("Signals found in the repository");
  });

  it("mostra as ameaças com as provas e a atribuição das cartas", () => {
    const html = render(analyzeLinddun(webApp("POST /login")));
    expect(html).toContain("<strong>Linking</strong>");
    expect(html).toContain("POST /login (api/main.py:1)");
    expect(html).toContain("CC BY 4.0");
  });

  it("um falso positivo sai das ameaças mas continua visível, com o motivo", () => {
    const report = analyzeLinddun(webApp("GET /search"));
    const [t] = report.threats;
    const mark = { id: "1", threat_id: t.threat_id, component_id: t.component_id, reason: "only public data" };
    const html = renderToStaticMarkup(<LinddunResults report={report} falsePositives={new Map([[threatKey(t), mark]])} onTriage={noop} onUndo={noop} />);
    expect(html).not.toContain("threat-report-status detected");
    expect(html).toContain("Marked as false positive (1)");
    expect(html).toContain("only public data");
  });

  it("sem login não há ações, e a análise rápida diz que o é", () => {
    const html = renderToStaticMarkup(<LinddunResults report={analyzeLinddun({ ...webApp("POST /login"), level: "overview" })} />);
    expect(html).not.toContain("Mark as False Positive");
    expect(html).toContain("Quick analysis based only on configuration files");
  });
});
