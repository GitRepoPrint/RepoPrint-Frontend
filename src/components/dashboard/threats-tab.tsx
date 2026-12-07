"use client";

import { useMemo } from "react";
import type { StrideReport } from "@/lib/api/stride";
import type { RepositoryAnalysis } from "@/lib/api/types";
import type { NodeRisk } from "@/lib/findings";
import { LinddunResults } from "@/linddun/components/linddun-results";
import type { LinddunFalsePositive } from "@/linddun/false-positives/api";
import type { LinddunReport, LinddunThreat } from "@/linddun/engine/types";

export type ThreatsTabProps = {
  analysis: RepositoryAnalysis;
  strideReport?: StrideReport | null;
  linddunReport?: LinddunReport | null;
  risks?: NodeRisk[];
  nodeId?: string;
  falsePositives?: ReadonlyMap<string, LinddunFalsePositive>;
  onTriage?: (threat: LinddunThreat) => void;
  onUndoTriage?: (falsePositive: LinddunFalsePositive) => void;
  onSelectNode?: (id: string) => void;
  onShowInDiagram?: (id: string) => void;
};

export function ThreatsTab({
  analysis,
  strideReport,
  linddunReport,
  falsePositives,
  onTriage,
  onUndoTriage,
}: ThreatsTabProps) {
  const { findings } = analysis;

  // Secção STRIDE preenchida com os resultados reais do endpoint GET /stride (ou fallback da análise)
  const strideRows = useMemo(() => {
    const rawFindings = strideReport?.findings;
    if (rawFindings && rawFindings.length > 0) {
      return rawFindings.map((f, idx) => {
        const id = `stride-${f.threat_id.toLowerCase()}-${f.component_id ?? "system"}-${idx}`;
        const compLabel = f.component_name || f.component_id || f.target_type || "Component";
        const flowLabel =
          f.source && f.target
            ? `${f.source} → ${f.target}${f.protocol ? ` (${f.protocol})` : ""}`
            : undefined;
        const fileLabel = f.file_path || flowLabel;
        const sev = String(f.severity || "Medium");

        return {
          id,
          threatId: f.threat_id,
          category: f.category,
          title: f.title,
          severity: sev,
          severityClass: sev.toLowerCase(),
          file: fileLabel,
          component: compLabel,
          description: f.description,
          mitigation: f.mitigation || "",
          references: f.references || [],
        };
      });
    }

    const repoStride = findings.filter((f) => f.framework === "STRIDE");
    if (repoStride.length > 0) {
      return repoStride.map((f, idx) => {
        const sevLabel =
          f.severity === "high" ? "High" : f.severity === "low" ? "Low" : "Medium";
        return {
          id: f.id || `stride-${idx}`,
          threatId: f.ref || "",
          category: f.category,
          title: f.title,
          severity: sevLabel,
          severityClass: f.severity,
          file: f.file !== "system" ? f.file : f.location,
          component: f.component,
          description: f.impactDetail || f.impact || f.title,
          mitigation: f.mitigation || "",
          references: f.regulatoryTags || [],
        };
      });
    }

    return [];
  }, [strideReport, findings]);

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
    <div className="threat-report-view">
      {/* 01 Executive Summary & Risk Overview (sem dados mock) */}
      <section className="formal-report-section">
        <div className="formal-section-title">
          <span>01</span>
          <h2>Executive Summary &amp; Risk Overview</h2>
        </div>
        <div className="threat-report-summary">
          <p style={{ color: "var(--c-text-2, #71717a)" }}>
            No executive summary available.
          </p>
        </div>
        <div className="threat-report-table-wrap">
          <table className="formal-table">
            <thead>
              <tr>
                <th>Component / File</th>
                <th>Risk</th>
                <th>Impact</th>
                <th>Probability</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={4} style={{ textAlign: "center", padding: "28px 16px", color: "var(--c-text-2, #71717a)" }}>
                  No risk overview data available.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 02 Threat Modeling Findings (STRIDE) */}
      <section className="formal-report-section">
        <div className="formal-section-title">
          <span>02</span>
          <h2>Threat Modeling Findings (STRIDE)</h2>
        </div>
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
                        title="Not available yet"
                      >
                        Mark as False Positive
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "32px 16px", color: "var(--c-text-2, #71717a)" }}>
                    No STRIDE threat modeling findings available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 03 Privacy Risk Assessment (LINDDUN GO) */}
      <section className="formal-report-section">
        <div className="formal-section-title">
          <span>03</span>
          <h2>Privacy Threat Modeling (LINDDUN GO)</h2>
        </div>
        {linddunReport ? (
          <LinddunResults report={linddunReport} falsePositives={falsePositives} onTriage={onTriage} onUndo={onUndoTriage} />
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
      </section>

      {/* 06 AI-Assisted Mitigations (SLM Recommendations) */}
      <section className="formal-report-section">
        <div className="formal-section-title">
          <span>06</span>
          <h2>AI-Assisted Mitigations (SLM Recommendations)</h2>
        </div>
        <div className="threat-report-summary" style={{ margin: 0 }}>
          <p style={{ color: "var(--c-text-2, #71717a)" }}>Not available</p>
        </div>
      </section>
    </div>
  );
}
