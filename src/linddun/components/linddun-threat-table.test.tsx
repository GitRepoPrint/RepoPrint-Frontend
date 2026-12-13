import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { analyzeLinddun, threatKey } from "@/linddun";
import { webApp } from "@/linddun/engine/fixture";
import { LinddunThreatTable } from "./linddun-threat-table";

const noop = () => undefined;

describe("tabela LINDDUN da análise sem login", () => {
  it("sem ameaças nem pistas diz que nada foi detetado, e não lista as cartas sem pistas", () => {
    const html = renderToStaticMarkup(<LinddunThreatTable report={analyzeLinddun(webApp("GET /"))} />);
    expect(html).toContain("No privacy threats detected automatically and no cards with evidence to review.");
    expect(html).not.toContain("Needs review");
  });

  it("diz o que \"Detected\" quer dizer só quando há ameaças detetadas", () => {
    expect(renderToStaticMarkup(<LinddunThreatTable report={analyzeLinddun(webApp("POST /users"))} />)).toContain("confirm each one before acting on it");
    expect(renderToStaticMarkup(<LinddunThreatTable report={analyzeLinddun(webApp("GET /"))} />)).not.toContain("confirm each one");
  });

  it("uma linha por ameaça detetada e por carta para rever com pistas, com o estado, a carta, a categoria e o componente", () => {
    const report = analyzeLinddun(webApp("POST /users"));
    const html = renderToStaticMarkup(<LinddunThreatTable report={report} />);
    const review = report.review.filter((r) => r.hints.length > 0);
    // o estado de cada linha (os botões do filtro têm a contagem a seguir, por isso não entram)
    expect(html.match(/>Detected</g)).toHaveLength(report.threats.length);
    expect(html.match(/>Needs review</g)).toHaveLength(review.length);
    for (const t of report.threats) {
      expect(html).toContain(t.title);
      expect(html).toContain(t.threat_id);
      expect(html).toContain(t.component_name);
    }
    expect(html).toContain("Not tied to one component");
    expect(html).toContain(`${report.threats.length} privacy threat`);
    expect(html).toContain("CC BY 4.0");
  });

  it("um falso positivo sai da tabela mas continua visível, com o motivo", () => {
    const report = analyzeLinddun(webApp("GET /search"));
    const [t] = report.threats;
    const mark = { id: "1", threat_id: t.threat_id, component_id: t.component_id, reason: "only public data" };
    const html = renderToStaticMarkup(<LinddunThreatTable report={report} falsePositives={new Map([[threatKey(t), mark]])} onTriage={noop} onUndo={noop} />);
    expect(html).toContain("Marked as false positive (1)");
    expect(html).toContain("only public data");
  });
});
