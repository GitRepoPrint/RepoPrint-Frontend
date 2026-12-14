"use client";

import { useMemo, useState } from "react";
import { AnalysisSection } from "@/components/threats/analysis-section";
import type { RepositoryAnalysis } from "@/lib/api/types";
import type { NodeRisk } from "@/lib/findings";
import { LinddunThreatTable } from "@/linddun/components/linddun-threat-table";
import { threatKey as linddunThreatKey } from "@/linddun/findings";
import type { LinddunFalsePositive } from "@/linddun/false-positives/api";
import type { LinddunReport, LinddunThreat } from "@/linddun/engine/types";
import { StrideResults } from "@/stride/components/stride-results";
import type { ThreatFocus } from "@/stride/components/stride-results";
import type { StrideFalsePositive } from "@/stride/false-positives/api";
import { groupByRule, threatKey as strideThreatKey } from "@/stride/findings";
import type { StrideReport, StrideThreat } from "@/stride/engine/types";

export type ThreatsTabProps = {
  analysis: RepositoryAnalysis;
  strideReport?: StrideReport | null;
  linddunReport?: LinddunReport | null;
  risks?: NodeRisk[];
  /** Vindo do diagrama: só as ameaças STRIDE desse componente. */
  focus?: ThreatFocus | null;
  onClearFocus?: () => void;
  falsePositives?: ReadonlyMap<string, LinddunFalsePositive>;
  onTriage?: (threat: LinddunThreat) => void;
  onUndoTriage?: (falsePositive: LinddunFalsePositive) => void;
  strideFalsePositives?: ReadonlyMap<string, StrideFalsePositive>;
  onTriageStride?: (threat: StrideThreat) => void;
  onUndoStrideTriage?: (falsePositive: StrideFalsePositive) => void;
  onShowInDiagram?: (findingId: string) => void;
};

export function ThreatsTab({
  analysis,
  strideReport,
  linddunReport,
  falsePositives,
  onTriage,
  onUndoTriage,
  strideFalsePositives,
  onTriageStride,
  onUndoStrideTriage,
  focus,
  onClearFocus,
  onShowInDiagram,
}: ThreatsTabProps) {
  const { findings } = analysis;
  const [open, setOpen] = useState({ stride: true, linddun: true });
  const openSection = (section: keyof typeof open) => (value: boolean) => setOpen((current) => ({ ...current, [section]: value }));

  // Contado como na análise sem login: as ameaças STRIDE por regra, mais as LINDDUN detetadas (sem os falsos positivos)
  const total = useMemo(() => {
    if (!strideReport && !linddunReport) return findings.length;
    const stride = strideReport ? groupByRule(strideReport.threats.filter((t) => !strideFalsePositives?.has(strideThreatKey(t)))).length : 0;
    const linddun = linddunReport ? linddunReport.threats.filter((t) => !falsePositives?.has(linddunThreatKey(t))).length : 0;
    return stride + linddun;
  }, [findings.length, strideReport, linddunReport, strideFalsePositives, falsePositives]);

  // Repositórios de demonstração: não têm relatório, só as ameaças de demonstração
  const strideRows = useMemo(() => {
    return findings
      .filter((f) => f.framework === "STRIDE")
      .map((f, idx) => ({
        id: f.id || `stride-${idx}`,
        threatId: f.ref || "",
        category: f.category,
        title: f.title,
        severity: f.severity === "high" ? "High" : f.severity === "low" ? "Low" : "Medium",
        severityClass: f.severity,
        file: f.file !== "system" ? f.file : f.location,
        component: f.component,
        description: f.impactDetail || f.impact || f.title,
        mitigation: f.mitigation || "",
        references: f.regulatoryTags || [],
      }));
  }, [findings]);

  // Repositórios de demonstração: não têm relatório, só as ameaças de demonstração
  const linddunRows = useMemo(() => {
    const repoLinddun = findings.filter((f) => f.framework === "LINDDUN");
    if (repoLinddun.length > 0) {
      return repoLinddun.map((f, idx) => {
        return {
          id: f.id || `linddun-${idx}`,
          threatId: f.ref || "",
          category: f.category,
          title: f.title,
          description: f.impactDetail || f.title,
          hotspot: f.topic || "Inbound User With Personal Data",
          threatSources: ["Organizational"],
          file: f.file !== "system" ? f.file : undefined,
          component: f.component,
        };
      });
    }

    return [];
  }, [findings]);

  return (
    <div className="threat-report-view threats-page">
      <section className="report-panel threats-panel findings-area">
        <div className="report-panel-heading">
          <div>
            <h3>Findings Breakdown</h3>
          </div>
          <span className="findings-count">{`${String(total).padStart(2, "0")} FINDINGS`}</span>
        </div>
        <div className="flex flex-col gap-6">
          {/* o âmbito diz-se uma vez aqui, para as duas análises */}
          {(strideReport || linddunReport) && (
            <p className="m-0 -mb-2 text-[13px] text-(--c-text-2)">
              {[strideReport, linddunReport].every((r) => !r || r.scope === "code")
                ? "Based on the source code and configuration."
                : "Configuration only: quick analysis based on configuration files, threats that only show in the code are not detected."}
            </p>
          )}
          <AnalysisSection icon="warning" tone="red" title="Security threats" method="STRIDE" open={open.stride} onOpenChange={openSection("stride")}>
            {strideReport ? (
              <StrideResults
                report={strideReport}
                showScope={false}
                falsePositives={strideFalsePositives}
                onTriage={onTriageStride}
                onUndo={onUndoStrideTriage}
                onShowInDiagram={onShowInDiagram}
                focus={focus}
                onClearFocus={onClearFocus}
              />
            ) : (
              <div className="threat-report-table-wrap">
                <table className="formal-table formal-table-stride">
                  <thead>
                    <tr>
                      <th className="col-threat">Threat</th>
                      <th className="col-component">Affected file / flow</th>
                      <th className="threat-report-severity-cell">Severity</th>
                      <th className="col-desc">Impact &amp; Mitigation</th>
                      <th className="col-controls">Regulatory controls</th>
                      <th className="col-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {strideRows.length > 0 ? (
                      strideRows.map((finding) => (
                        <tr key={finding.id}>
                          <td>
                            <strong>{finding.category}</strong>
                            {finding.title && finding.title !== finding.category && (
                              <div className="threat-report-context">
                                {finding.threatId ? `[${finding.threatId}] ` : ""}
                                {finding.title}
                              </div>
                            )}
                          </td>
                          <td>
                            {finding.file ? <code>{finding.file}</code> : null}
                            {finding.file && finding.component ? " " : null}
                            {finding.component && (
                              <span className="threat-report-context">
                                {finding.file ? `(${finding.component})` : finding.component}
                              </span>
                            )}
                          </td>
                          <td className="threat-report-severity-cell">
                            <span className={`threat-report-severity ${finding.severityClass}`}>
                              {finding.severity}
                            </span>
                          </td>
                          <td>
                            <div className="threat-report-desc">
                              {finding.description}
                            </div>
                            {finding.mitigation && (
                              <div className="threat-report-context" style={{ marginTop: "4px" }}>
                                {finding.mitigation}
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="threat-report-tags">
                              {finding.references.map((ref) => (
                                <span className="threat-report-tag" key={ref}>
                                  {ref}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="threat-report-action-cell">
                            <button
                              type="button"
                              className="threat-report-action disabled"
                              disabled
                              title="Available only with a STRIDE report"
                            >
                              Mark as False Positive
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} style={{ textAlign: "center", padding: "32px 16px", color: "var(--c-text-2, #71717a)" }}>
                          STRIDE threat analysis is not available for this repository.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </AnalysisSection>

          <AnalysisSection icon="lock" tone="orange" title="Privacy threats" method="LINDDUN" open={open.linddun} onOpenChange={openSection("linddun")}>
            {linddunReport ? (
              <LinddunThreatTable report={linddunReport} falsePositives={falsePositives} onTriage={onTriage} onUndo={onUndoTriage} />
            ) : (
              <div className="threat-report-table-wrap">
                <table className="formal-table formal-table-linddun">
                  <thead>
                    <tr>
                      <th className="col-threat">Privacy Threat / Card</th>
                      <th className="col-component">Affected component</th>
                      <th className="col-hotspot">Hotspot</th>
                      <th className="col-source">Threat source</th>
                      <th className="col-desc">Description &amp; Consequences</th>
                      <th className="col-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linddunRows.length > 0 ? (
                      linddunRows.map((finding) => {
                        return (
                          <tr key={finding.id}>
                            <td>
                              <strong>{finding.category}</strong>
                              {finding.title && finding.title !== finding.category && (
                                <div className="threat-report-context">
                                  {finding.threatId ? `[${finding.threatId}] ` : ""}
                                  {finding.title}
                                </div>
                              )}
                            </td>
                            <td>
                              {finding.file ? <code>{finding.file}</code> : null}
                              {finding.file && finding.component ? " " : null}
                              {finding.component && (
                                <span className="threat-report-context">
                                  {finding.file ? `(${finding.component})` : finding.component}
                                </span>
                              )}
                            </td>
                            <td>
                              <span className="threat-report-hotspot-badge">{finding.hotspot}</span>
                            </td>
                            <td>
                              <div className="threat-report-tags">
                                {finding.threatSources.map((source) => (
                                  <span className="threat-report-tag" key={source}>
                                    {source}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td>
                              <div className="threat-report-desc">
                                {finding.description}
                              </div>
                            </td>
                            <td className="threat-report-action-cell">
                              <button
                                type="button"
                                className="threat-report-action"
                                disabled
                                title="Available only with a LINDDUN report"
                              >
                                Mark as False Positive
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} style={{ textAlign: "center", padding: "32px 16px", color: "var(--c-text-2, #71717a)" }}>
                          LINDDUN privacy analysis is not available for this repository.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </AnalysisSection>
        </div>
      </section>
    </div>
  );
}
