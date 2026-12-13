"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { RequestLog } from "@/components/dev/request-log";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon";
import { useAuth } from "@/lib/auth/auth-provider";
import { fileBaseName } from "@/lib/download";
import { printReport } from "@/lib/print";
import type { InstantReport as Report } from "@/lib/api/types";
import type { DfdGraph } from "@/lib/dfd/schema";
import { LinddunResults } from "@/linddun/components/linddun-results";
import type { UseLinddunResult } from "@/linddun";
import { StrideResults } from "@/stride/components/stride-results";
import type { ThreatFocus } from "@/stride/components/stride-results";
import { groupByRule } from "@/stride/findings";
import type { StrideReport } from "@/stride/engine/types";
import type { UseStrideResult } from "@/stride";
import { ActivityCard } from "./activity-card";
import { InstantDfd } from "./instant-dfd";
import type { DiagramTarget } from "./instant-dfd";
import { UnavailableFrameworkCard, UnavailablePanel } from "./unavailable-card";

type FrameworkCardProps = {
  label: string;
  icon: IconName;
  tone: "red" | "orange";
  bar: "stride" | "linddun";
  status: UseLinddunResult["status"];
  summary: { total_findings: number; by_category: Record<string, number> } | null;
  analyzing: string;
  /** O que o número conta. */
  unit?: string;
};

/** O resumo de uma análise (STRIDE ou LINDDUN): total, as categorias com mais ameaças e o gráfico por categoria. */
function FrameworkCard({ label, icon, tone, bar, status, summary, analyzing, unit = "Findings" }: FrameworkCardProps) {
  if (!summary) {
    if (status !== "loading") return <UnavailableFrameworkCard label={label} icon={icon} iconTone={tone} />;
    return (
      <section className="report-panel framework-card">
        <div className="report-kpi-label">
          <span className={`report-kpi-icon ${tone}`}><Icon name={icon} size={17} /></span> {label}
        </div>
        <div className="report-kpi-value">... <small>Findings</small></div>
        <div className="report-kpi-foot">{analyzing}</div>
      </section>
    );
  }
  const max = Math.max(1, ...Object.values(summary.by_category));
  return (
    <section className="report-panel framework-card">
      <div className="report-kpi-label">
        <span className={`report-kpi-icon ${tone}`}><Icon name={icon} size={17} /></span> {label}
      </div>
      <div className="report-kpi-value">{summary.total_findings} <small>{unit}</small></div>
      <div className="report-kpi-foot">
        {Object.entries(summary.by_category)
          .filter(([, count]) => count > 0)
          .slice(0, 3)
          .map(([cat, count]) => (
            <span key={cat} className="framework-card-tag">
              <span className="framework-card-sep">·</span>
              <span>{count} {cat}</span>
            </span>
          ))}
      </div>

      <details className="framework-card-more">
        <summary aria-label={`${label}: show breakdown by category`}>
          <span className="report-kpi-detail">Breakdown by category</span>
          <span className="disclosure-pill"><span className="disclosure-icon"><Icon name="chevron" size={16} /></span></span>
        </summary>
        <ul className="category-chart-list">
          {Object.entries(summary.by_category).map(([cat, count]) => (
            <li key={cat} className={count === 0 ? "is-empty" : undefined}>
              <span className="category-chart-label">{cat}</span>
              <span className="category-chart-track" aria-hidden="true">
                <span className={`category-chart-bar ${bar}`} style={{ width: `${(count / max) * 100}%` }} />
              </span>
              <span className="category-chart-count">{count}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/** Caixa de cada análise: um tom acima do painel, para se ver onde acaba uma e começa a outra. */
const ANALYSIS_BOX = "flex flex-col gap-3 rounded-2xl border border-border bg-[var(--c-surface-2)] p-3 sm:p-5";

/** O título de cada análise, com o ícone e a cor do cartão do topo. */
function AnalysisTitle({ icon, tone, title, method }: { icon: IconName; tone: "red" | "orange"; title: string; method: string }) {
  return (
    <h4 className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border pb-3 font-['Space_Grotesk'] text-xl font-bold text-foreground">
      <span className={`report-kpi-icon ${tone}`}><Icon name={icon} size={17} /></span>
      {title}
      <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-[var(--c-text-2)]">{method}</span>
    </h4>
  );
}

const plural = (n: number, word: string) => `${n === 1 ? word : `${word}s`}`;

/** O cartão do STRIDE conta como a tabela: ameaças (uma por regra) e não cada sítio afetado. */
function strideCard(report: StrideReport) {
  const groups = groupByRule(report.threats);
  const places = report.threats.length;
  return {
    summary: {
      total_findings: groups.length,
      by_category: Object.fromEntries(Object.keys(report.summary.by_category).map((c) => [c, groups.filter((g) => g.rule.category === c).length])),
    },
    unit: `${plural(groups.length, "threat")} in ${places} ${plural(places, "place")}`,
  };
}

export function InstantReport({
  report,
  strideResult,
  linddunResult,
  analysisGraph,
  exportWaiting,
}: {
  report: Report;
  strideResult?: UseStrideResult;
  linddunResult?: UseLinddunResult;
  analysisGraph?: DfdGraph | null;
  /** Ainda falta alguma análise: o relatório sairia incompleto, por isso o botão fica desligado. */
  exportWaiting?: boolean;
}) {
  const router = useRouter();
  const { authenticated } = useAuth();

  const strideReport = strideResult?.report ?? null;
  const linddunReport = linddunResult?.report ?? null;
  const linddunStatus = linddunResult?.status ?? "idle";
  const card = strideReport ? strideCard(strideReport) : null;

  // ligação entre o diagrama e a tabela, como nos separadores do dashboard
  const [focus, setFocus] = useState<ThreatFocus | null>(null);
  const [target, setTarget] = useState<DiagramTarget | null>(null);
  const diagramRef = useRef<HTMLElement>(null);
  const findingsRef = useRef<HTMLElement>(null);
  const goTo = (element: HTMLElement | null) => element?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  const openThreats = (next: ThreatFocus) => {
    setFocus(next);
    goTo(findingsRef.current);
  };
  const showInDiagram = (findingId: string) => {
    setTarget({ findingId });
    goTo(diagramRef.current);
  };
  // Os dois motores analisam o mesmo DFD (loadDfd): carregam e falham juntos
  const status = strideReport || linddunReport ? "ready" : strideResult?.status === "loading" || linddunStatus === "loading" ? "loading" : strideResult?.status === "error" || linddunStatus === "error" ? "error" : "idle";
  const error = strideResult?.error ?? linddunResult?.error;
  const total = strideReport || linddunReport ? (strideReport?.summary.total_findings ?? 0) + (linddunReport?.summary.total_findings ?? 0) : null;
  const retry = () => {
    strideResult?.refetch();
    linddunResult?.refetch();
  };

  return (
    <section className="fingerprint-report" aria-labelledby="fingerprint-title">
      <div className="report-heading">
        <div className="report-title-group">
          <h2 id="fingerprint-title">Repository Fingerprint</h2>
          <div className="report-repo">
            <Icon name="github" size={18} />
            <strong>{report.repository}</strong>
            <span className="report-mono">SHA <b>N/A</b></span>
            <span className="report-branch"><Icon name="branch" size={14} /> {report.branch}</span>
          </div>
        </div>
        <div className="report-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={() => printReport(`${fileBaseName(report.repository)}-audit-report`)}
            disabled={exportWaiting}
            aria-busy={exportWaiting || undefined}
            title={exportWaiting ? "The report can be exported when the analyses finish" : undefined}
          >
            <Icon name="download" size={16} /> Export PDF Report
          </button>
        </div>
      </div>

      <div className="framework-cards">
        <FrameworkCard
          label="THREAT MODELING · STRIDE"
          icon="warning"
          tone="red"
          bar="stride"
          status={strideResult?.status ?? "idle"}
          summary={card?.summary ?? null}
          unit={card?.unit}
          analyzing="Analyzing security threats…"
        />
        <FrameworkCard
          label="PRIVACY · LINDDUN / GDPR"
          icon="lock"
          tone="orange"
          bar="linddun"
          status={linddunStatus}
          summary={linddunReport?.summary ?? null}
          analyzing="Analyzing privacy threats…"
        />

        <ActivityCard activity={report.activity} />
      </div>

      <section ref={diagramRef} className="report-panel architecture-panel dfd-area">
        <div className="report-panel-heading">
          <div>
            <span className="section-kicker">SEMI-AUTOMATED DFD</span>
            <h3>Architecture preview</h3>
          </div>
          <span className="schema-preview">DFD · PREVIEW</span>
        </div>
        <InstantDfd
          key={report.repository}
          repository={report.repository}
          analysisGraph={analysisGraph}
          strideReport={strideReport}
          linddunReport={linddunReport}
          target={target}
          onOpenThreats={openThreats}
        />
      </section>

      <section ref={findingsRef} className="report-panel threats-panel findings-area">
        <div className="report-panel-heading">
          <div>
            <span className="section-kicker">THREATS &amp; PRIVACY BREAKDOWN</span>
            <h3>Findings</h3>
          </div>
          <span className="findings-count">
            {total !== null ? `${String(total).padStart(2, "0")} FINDINGS` : "N/A FINDINGS"}
          </span>
        </div>

        {status === "ready" ? (
          <div className="flex flex-col gap-6">
            {strideReport && (
              <div className={ANALYSIS_BOX}>
                <AnalysisTitle icon="warning" tone="red" title="Security threats" method="STRIDE" />
                <StrideResults report={strideReport} focus={focus} onClearFocus={() => setFocus(null)} onShowInDiagram={showInDiagram} />
              </div>
            )}
            {linddunReport && (
              <div className={ANALYSIS_BOX}>
                <AnalysisTitle icon="lock" tone="orange" title="Privacy threats" method="LINDDUN GO" />
                <LinddunResults report={linddunReport} />
              </div>
            )}
          </div>
        ) : status === "loading" ? (
          <div className="repo-empty">
            <span className="analysis-spinner large" style={{ margin: "0 auto 12px" }} />
            <strong>Analyzing security and privacy threats</strong>
            <p>Evaluating STRIDE and LINDDUN GO rules for {report.repository}…</p>
          </div>
        ) : status === "error" ? (
          <div className="repo-empty">
            <strong>Threat analysis unavailable</strong>
            <p>{error}</p>
            <button type="button" className="button button-outline" style={{ marginTop: "12px" }} onClick={retry}>
              Retry analysis
            </button>
          </div>
        ) : (
          <UnavailablePanel message="The code of this repository has not been analyzed, so there are no findings to show." />
        )}
      </section>

      <RequestLog requests={report.activity.requests} via="from the browser" />

      {!authenticated && (
        <div className="report-cta">
          <span className="report-cta-icon"><Icon name="lock" size={20} /></span>
          <p>State-free analysis completed. Long-term metric persistence, commit history, private repository auditing, and manual DFD editing on the canvas require an authenticated session.</p>
          <button type="button" className="button button-primary" onClick={() => router.push("/login")}>
            Sign In <Icon name="arrowRight" size={16} />
          </button>
        </div>
      )}
    </section>
  );
}
