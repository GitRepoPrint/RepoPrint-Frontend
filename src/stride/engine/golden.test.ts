// O motor TypeScript dá as mesmas respostas que o motor Python que substitui (ver __fixtures__/README.md): para cada DFD real,
// as mesmas ameaças, pela mesma ordem, com os mesmos valores; e as mesmas contagens e a mesma matriz STRIDE.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DfdGraph } from "@/lib/dfd/schema";
import { analyzeStride } from "./engine";

const FIXTURES = join(__dirname, "__fixtures__");
const CASES = readdirSync(FIXTURES).filter((f) => f.endsWith(".input.json")).map((f) => f.replace(".input.json", ""));
const read = (name: string) => JSON.parse(readFileSync(join(FIXTURES, name), "utf8"));

/** Os campos que o Python dava. Os que não punha (num elemento não há origem nem destino) valem null. */
const COMPARED = [
  "threat_id", "component_id", "component_name", "category", "stride_letter",
  "severity", "base_severity", "exposure_level", "risk_rationale",
  "target_type", "finding_type", "confidence",
  "title", "description", "mitigation", "references",
  "source", "target", "protocol", "file_path",
] as const;
const pick = (finding: object) => Object.fromEntries(COMPARED.map((k) => [k, (finding as Record<string, unknown>)[k] ?? null]));

describe("paridade com o motor Python", () => {
  it("tem os três casos", () => expect(CASES.sort()).toEqual(["flask-detail", "voting-combined", "voting-overview"]));

  describe.each(CASES)("%s", (name) => {
    const expected = read(`${name}.expected.json`);
    const report = analyzeStride(read(`${name}.input.json`) as DfdGraph);

    it("dá as mesmas ameaças, pela mesma ordem", () => {
      expect(report.threats.map(pick)).toEqual(expected.findings.map(pick));
    });

    it("dá as mesmas contagens e a mesma matriz", () => {
      expect(report.summary.total_findings).toBe(expected.total_findings);
      expect(report.summary.by_category).toEqual(expected.summary_by_category);
      expect(report.summary.by_severity).toEqual(expected.summary_by_severity);
      expect(report.summary.by_type).toEqual(expected.summary_by_type);
      expect(report.summary.by_confidence).toEqual(expected.summary_by_confidence);
      expect(report.stride_matrix).toEqual(expected.stride_matrix);
    });
  });
});
