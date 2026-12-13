"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon";
import { useAuth } from "@/lib/auth/auth-provider";
import { fileBaseName } from "@/lib/download";
import { printReport } from "@/lib/print";
import type { InstantReport as Report } from "@/lib/api/types";
import type { DfdGraph } from "@/lib/dfd/schema";
import { LinddunThreatTable } from "@/linddun/components/linddun-threat-table";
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

const plural = (n: number, word: string) => `${n === 1 ? word : `${word}s`}`;

type FrameworkCardProps = {
  label: string;
  icon: IconName;
  tone: "red" | "orange";
  bar: "stride" | "linddun";
  status: UseLinddunResult["status"];
  summary: { total_findings: number; by_category: Record<string, number> } | null;
  analyzing: string;
  /** Uma linha por baixo de "findings": onde estão (STRIDE) ou o que falta rever (LINDDUN). */
  detail?: string;
};

/** O resumo de uma análise (STRIDE ou LINDDUN): total, as categorias com mais ameaças e o gráfico por categoria. */
function FrameworkCard({ label, icon, tone, bar, status, summary, analyzing, detail }: FrameworkCardProps) {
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
      {/* o número conta as linhas da tabela de cada análise, por isso os dois cartões dizem o mesmo: "findings" */}
      <div className="framework-card-figure">
        <span className="framework-card-total">{summary.total_findings}</span>
        <span className="framework-card-unit">
          <strong>{plural(summary.total_findings, "finding")}</strong>
          {detail && <span>{detail}</span>}
        </span>
      </div>
      {/* o mesmo botão do "Repository details" do cartão da atividade */}
      <details className="activity-more framework-card-more">
        <summary aria-label={`${label}: show breakdown by category`}>Breakdown by category</summary>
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

/**
 * Os menus dos cartões do topo ("Breakdown by category", "Repository details") fecham com um clique fora ou com Esc.
 * Guarda também a altura dos cartões fechados (--card-h) e onde está o botão de cada um (--menu-gap): com um aberto,
 * os outros não esticam e o botão do aberto não sobe.
 */
function useCloseCardMenus() {
  const cards = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = cards.current;
    if (!container) return;
    const measure = () => {
      if (container.querySelector("details[open]")) return;
      container.style.removeProperty("--card-h");
      const height = Math.max(0, ...[...container.children].map((card) => (card as HTMLElement).offsetHeight));
      if (height) container.style.setProperty("--card-h", `${height}px`);
      // o espaço que empurra o botão para o fundo: ao abrir, fica, para o botão não subir
      for (const card of container.children) {
        const menu = card.querySelector<HTMLElement>(":scope > details");
        const above = menu?.previousElementSibling as HTMLElement | null;
        if (menu && above) (card as HTMLElement).style.setProperty("--menu-gap", `${menu.offsetTop - (above.offsetTop + above.offsetHeight)}px`);
      }
    };
    const close = (keep?: Node) => {
      for (const menu of container.querySelectorAll("details[open]")) if (!keep || !menu.contains(keep)) menu.removeAttribute("open");
    };
    // antes de um menu abrir (o pointerdown e o keydown vêm antes do clique), com todos fechados, mede-se outra vez
    const onPointer = (event: PointerEvent) => {
      close(event.target as Node);
      measure();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      measure();
    };
    measure();
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    // os cartões mudam quando cada análise acaba, e a largura com a janela
    const changes = new MutationObserver(measure);
    changes.observe(container, { childList: true, subtree: true, characterData: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure); // jsdom, nos testes, não tem
    resize?.observe(container);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      changes.disconnect();
      resize?.disconnect();
    };
  }, []);
  return cards;
}

/** Caixa de cada análise: um tom acima do painel, para se ver onde acaba uma e começa a outra. */
const ANALYSIS_BOX = "flex flex-col gap-3 rounded-2xl border border-border bg-[var(--c-surface-2)] p-3 sm:p-5";

/** O botão que abre e fecha uma secção, com a mesma seta dos cartões do topo. */
function SectionToggle({ open, title }: { open: boolean; title: string }) {
  return (
    <CollapsibleTrigger className="section-toggle disclosure-pill" aria-label={`${open ? "Hide" : "Show"} ${title}`} title={open ? "Hide" : "Show"}>
      <span className="disclosure-icon"><Icon name="chevron" size={16} /></span>
    </CollapsibleTrigger>
  );
}

/** Uma análise (STRIDE ou LINDDUN) que se pode recolher: o título fica sempre à vista. */
function AnalysisSection({ icon, tone, title, method, open, onOpenChange, children }: {
  icon: IconName;
  tone: "red" | "orange";
  title: string;
  method: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className={`${ANALYSIS_BOX} group/analysis`}>
      <div className="flex items-center gap-3 border-b border-border pb-3 group-data-[state=closed]/analysis:border-b-0 group-data-[state=closed]/analysis:pb-0">
        <h4 className="m-0 flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 font-['Space_Grotesk'] text-xl font-bold text-foreground">
          <span className={`report-kpi-icon ${tone}`}><Icon name={icon} size={17} /></span>
          {title}
          <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-[var(--c-text-2)]">{method}</span>
        </h4>
        <SectionToggle open={open} title={title} />
      </div>
      {/* forceMount: fechada, a análise fica escondida mas guarda os filtros e a página em que estava */}
      <CollapsibleContent forceMount className="flex flex-col gap-3 data-[state=closed]:hidden">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** O cartão do STRIDE conta como a tabela: ameaças (uma por regra) e não cada sítio afetado. */
function strideSummary(report: StrideReport) {
  const groups = groupByRule(report.threats);
  return {
    total_findings: groups.length,
    by_category: Object.fromEntries(Object.keys(report.summary.by_category).map((c) => [c, groups.filter((g) => g.rule.category === c).length])),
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
  const strideCardSummary = strideReport ? strideSummary(strideReport) : null;
  // as cartas para rever que a tabela mostra: as que têm pistas no repositório (as outras são só as perguntas do baralho)
  const linddunToReview = linddunReport?.review.filter((r) => r.hints.length > 0).length ?? 0;

  // ligação entre o diagrama e a tabela, como nos separadores do dashboard
  const [focus, setFocus] = useState<ThreatFocus | null>(null);
  const [target, setTarget] = useState<DiagramTarget | null>(null);
  // as secções vêm abertas; quem as fecha pode voltar a abri-las
  const [open, setOpen] = useState({ diagram: true, stride: true, linddun: true });
  const openSection = (section: keyof typeof open) => (value: boolean) => setOpen((current) => ({ ...current, [section]: value }));
  const diagramRef = useRef<HTMLElement>(null);
  const cardsRef = useCloseCardMenus();
  const findingsRef = useRef<HTMLElement>(null);
  const goTo = (element: HTMLElement | null) => element?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  const openThreats = (next: ThreatFocus) => {
    setFocus(next);
    openSection("stride")(true);
    goTo(findingsRef.current);
  };
  const showInDiagram = (findingId: string) => {
    setTarget({ findingId });
    openSection("diagram")(true);
    goTo(diagramRef.current);
  };
  // Os dois motores analisam o mesmo DFD (loadDfd): carregam e falham juntos
  const status = strideReport || linddunReport ? "ready" : strideResult?.status === "loading" || linddunStatus === "loading" ? "loading" : strideResult?.status === "error" || linddunStatus === "error" ? "error" : "idle";
  const error = strideResult?.error ?? linddunResult?.error;
  // a mesma conta dos cartões: as ameaças STRIDE agrupadas por regra (não os sítios) mais as ameaças LINDDUN
  const total = strideReport || linddunReport ? (strideCardSummary?.total_findings ?? 0) + (linddunReport?.summary.total_findings ?? 0) : null;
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

      <div ref={cardsRef} className="framework-cards">
        <FrameworkCard
          label="SECURITY THREATS - STRIDE"
          icon="warning"
          tone="red"
          bar="stride"
          status={strideResult?.status ?? "idle"}
          summary={strideCardSummary}
          detail={strideReport ? `in ${strideReport.threats.length} ${plural(strideReport.threats.length, "place")}` : undefined}
          analyzing="Analyzing security threats…"
        />
        <FrameworkCard
          label="PRIVACY THREATS - LINDDUN"
          icon="lock"
          tone="orange"
          bar="linddun"
          status={linddunStatus}
          summary={linddunReport?.summary ?? null}
          detail={linddunToReview ? `${linddunToReview} ${plural(linddunToReview, "card")} to review` : undefined}
          analyzing="Analyzing privacy threats…"
        />

        <ActivityCard activity={report.activity} />
      </div>

      <Collapsible asChild open={open.diagram} onOpenChange={openSection("diagram")}>
        <section ref={diagramRef} className="report-panel architecture-panel dfd-area">
          <div className="report-panel-heading">
            <h3>Architecture preview</h3>
            <div className="report-panel-heading-end">
              <SectionToggle open={open.diagram} title="Architecture preview" />
            </div>
          </div>
          {/* forceMount: fechado, o diagrama fica escondido mas guarda o zoom e o componente escolhido */}
          <CollapsibleContent forceMount className="data-[state=closed]:hidden">
            <InstantDfd
              key={report.repository}
              repository={report.repository}
              analysisGraph={analysisGraph}
              strideReport={strideReport}
              linddunReport={linddunReport}
              target={target}
              onOpenThreats={openThreats}
            />
          </CollapsibleContent>
        </section>
      </Collapsible>

      <section ref={findingsRef} className="report-panel threats-panel findings-area">
        <div className="report-panel-heading">
          <div>
            <h3>Findings Breakdown</h3>
          </div>
          <span className="findings-count">
            {total !== null ? `${String(total).padStart(2, "0")} FINDINGS` : "N/A FINDINGS"}
          </span>
        </div>

        {status === "ready" ? (
          <div className="flex flex-col gap-6">
            {/* o âmbito diz-se uma vez aqui, para as duas análises */}
            <p className="m-0 -mb-2 text-[13px] text-(--c-text-2)">
              {[strideReport, linddunReport].every((r) => !r || r.scope === "code")
                ? "Based on the source code and configuration."
                : "Configuration only: quick analysis based on configuration files, threats that only show in the code are not detected."}
            </p>
            {strideReport && (
              <AnalysisSection icon="warning" tone="red" title="Security threats" method="STRIDE" open={open.stride} onOpenChange={openSection("stride")}>
                <StrideResults report={strideReport} showScope={false} focus={focus} onClearFocus={() => setFocus(null)} onShowInDiagram={showInDiagram} />
              </AnalysisSection>
            )}
            {linddunReport && (
              <AnalysisSection icon="lock" tone="orange" title="Privacy threats" method="LINDDUN" open={open.linddun} onOpenChange={openSection("linddun")}>
                <LinddunThreatTable report={linddunReport} />
              </AnalysisSection>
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
