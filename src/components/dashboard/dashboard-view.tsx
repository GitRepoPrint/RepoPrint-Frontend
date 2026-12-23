"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import { AnalysisRecorder } from "@/components/history/analysis-recorder";
import { SavedBanner } from "@/components/history/saved-banner";
import { SharedBanner } from "@/components/shared/shared-banner";
import { DashboardReportDocument } from "@/components/report/dashboard-report-document";
import { reportDfdForDashboard } from "@/components/report/report-dfd";
import { Icon } from "@/components/ui/icon";
import { LoadingPanel } from "@/components/ui/loading-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useRepositoryDfd } from "@/hooks/use-repository-dfd";
import { attachLinddunFindingsToDfdModel, repositoryLinddunFindings, useLinddun } from "@/linddun";
import type { LinddunReport, LinddunThreat } from "@/linddun";
import { threatKey as linddunThreatKey } from "@/linddun/findings";
import { useLinddunFalsePositives } from "@/linddun/false-positives/use-linddun-false-positives";
import type { LinddunFalsePositive } from "@/linddun/false-positives/api";
import { repoSlug } from "@/lib/api/repositories";
import { forgetDfd } from "@/lib/dfd/analysis-graph";
import { combineGraphs } from "@/lib/dfd/combine";
import { scopeOf, scopeSuffix, submodulesOf } from "@/lib/dfd/scope";
import type { SubmoduleInfo } from "@/lib/dfd/scope";
import { risksByNode } from "@/lib/findings";
import { fileBaseName } from "@/lib/download";
import { printReport } from "@/lib/print";
import { useSavedAnalysis } from "@/lib/saved-analysis";
import type { RepositoryAnalysis } from "@/lib/api/types";
import { attachStrideFindingsToDfdModel, repositoryStrideFindings, useStride } from "@/stride";
import type { StrideReport, StrideThreat } from "@/stride";
import { threatKey as strideThreatKey } from "@/stride/findings";
import { useStrideFalsePositives } from "@/stride/false-positives/use-stride-false-positives";
import type { StrideFalsePositive } from "@/stride/false-positives/api";
import { DashboardHeader } from "./dashboard-header";
import { DfdTab } from "./dfd-tab";
import { LockedPanel } from "./locked-panel";
import { FalsePositiveModal } from "@/components/threats/false-positive-modal";
import { NotAvailableCard } from "./not-available-card";
import { TeamTab } from "./team-tab";
import { ThreatsTab } from "./threats-tab";
import type { ThreatFocus } from "@/stride/components/stride-results";

type Tab = "threats" | "dfd" | "team";

/** A ameaça que se está a marcar como falso positivo, e de que análise é. */
type Triaged = { framework: "STRIDE"; threat: StrideThreat } | { framework: "LINDDUN"; threat: LinddunThreat };

export const TABS: { id: Tab; label: string }[] = [
  { id: "threats", label: "Threat Modeling" },
  { id: "dfd", label: "Inferred Architecture & Data Flow Diagram" },
  { id: "team", label: "Team Dynamics & Repository Hygiene" },
];

const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.id === value);

export function DashboardView({ analysis }: { analysis: RepositoryAnalysis }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { notify } = useToast();
  // Dentro de uma análise guardada esta é a mesma página, só que com o que se guardou (ver lib/saved-analysis.tsx)
  const saved = useSavedAnalysis();

  const rawTab = searchParams.get("tab");
  const isDemo = analysis.source === "demo";
  const shared = saved?.shared;
  const locked: Record<Tab, boolean> = { threats: shared?.permissions.threats === false, dfd: shared?.permissions.threats === false, team: shared?.permissions.git_stats === false };
  const anyLocked = locked.threats || locked.team;
  const tab: Tab = isTab(rawTab) ? rawTab : locked.threats ? "team" : "threats";
  const savedGraph = useMemo(() => {
    if (!saved?.dfd) return undefined;
    return saved.dfd.detail ? combineGraphs(saved.dfd.overview, saved.dfd.detail) : saved.dfd.overview;
  }, [saved]);
  const analyzed = isDemo || locked.threats || (saved && !savedGraph) ? "" : analysis.repository;

  const [branch, setBranch] = useState(analysis.defaultBranch);
  const [submodules, setSubmodules] = useState(false);
  const scope = useMemo(() => (isDemo || saved ? undefined : scopeOf(branch, analysis.defaultBranch, submodules)), [isDemo, saved, branch, analysis.defaultBranch, submodules]);

  const stride = useStride(analyzed, { code: true, scope, graph: savedGraph });
  const strideFalsePositives = useStrideFalsePositives(analyzed, shared?.repositoryId);
  const strideDismissed = useMemo(() => new Set(strideFalsePositives.byThreat.keys()), [strideFalsePositives.byThreat]);
  const { report, status, error, refetch } = useLinddun(analyzed, { code: true, scope, graph: savedGraph });
  const falsePositives = useLinddunFalsePositives(analyzed, shared?.repositoryId);
  const dismissed = useMemo(() => new Set(falsePositives.byThreat.keys()), [falsePositives.byThreat]);
  // O DFD carrega-se aqui (e não só no separador do diagrama): o relatório em PDF também o usa
  const liveDfd = useRepositoryDfd(analysis.repository, { enabled: analyzed !== "", scope });

  const strideFindings = useMemo(() => {
    if (isDemo) return analysis.findings.filter((f) => f.framework === "STRIDE");
    return repositoryStrideFindings(stride.report, strideDismissed);
  }, [analysis.findings, isDemo, stride.report, strideDismissed]);

  const linddunFindings = useMemo(() => {
    if (isDemo) return analysis.findings.filter((f) => f.framework === "LINDDUN");
    return repositoryLinddunFindings(report, dismissed);
  }, [analysis.findings, isDemo, report, dismissed]);

  const effectiveDfd = useMemo(() => {
    if (isDemo) return analysis.dfd;
    const model = attachStrideFindingsToDfdModel(analysis.dfd, stride.report, strideFindings);
    return attachLinddunFindingsToDfdModel(model, report, linddunFindings);
  }, [isDemo, analysis.dfd, stride.report, strideFindings, report, linddunFindings]);

  const effectiveFindings = useMemo(() => {
    return [...strideFindings, ...linddunFindings];
  }, [strideFindings, linddunFindings]);

  const risks = useMemo(() => risksByNode(effectiveDfd, effectiveFindings), [effectiveDfd, effectiveFindings]);

  // O relatório em PDF: o que os separadores mostram, sem os falsos positivos
  const reportStride = useMemo<StrideReport | null>(
    () => stride.report && { ...stride.report, threats: stride.report.threats.filter((t) => !strideDismissed.has(strideThreatKey(t))) },
    [stride.report, strideDismissed],
  );
  const reportLinddun = useMemo<LinddunReport | null>(
    () => report && { ...report, threats: report.threats.filter((t) => !dismissed.has(linddunThreatKey(t))) },
    [report, dismissed],
  );
  const { dfd: liveDfdState, detail: liveDetail } = liveDfd;
  const reportDfd = useMemo(
    () =>
      isDemo
        ? undefined
        : reportDfdForDashboard({ dfd: liveDfdState, detail: liveDetail }, { status: stride.status, graph: stride.graph }, saved !== null, { strideReport: stride.report, linddunReport: report, findings: effectiveFindings }),
    [isDemo, saved, liveDfdState, liveDetail, stride.status, stride.graph, stride.report, report, effectiveFindings],
  );

  // O relatório é o que há no momento em que se imprime: espera-se pelas análises e pelos falsos positivos (que o relatório
  // tira). Uma análise que falhou conta como acabada, porque o relatório diz que não correu.
  const exportWaiting =
    !isDemo &&
    (stride.status === "loading" ||
      status === "loading" ||
      strideFalsePositives.loading ||
      falsePositives.loading ||
      reportDfd?.status === "loading" ||
      (reportDfd?.status === "ready" && reportDfd.readingCode));

  const effectiveAnalysis = useMemo<RepositoryAnalysis>(
    () => ({
      ...analysis,
      findings: effectiveFindings,
      dfd: {
        ...effectiveDfd,
        nodes: effectiveDfd.nodes.length > 0 ? effectiveDfd.nodes : risks.map((r) => r.node),
      },
    }),
    [analysis, effectiveFindings, effectiveDfd, risks],
  );

  const foundSubmodules = useMemo(() => submodulesOf(stride.graph), [stride.graph]);
  const [submoduleItems, setSubmoduleItems] = useState<SubmoduleInfo[]>([]);
  if (foundSubmodules.length > 0 && foundSubmodules !== submoduleItems) setSubmoduleItems(foundSubmodules);
  if (stride.graph && foundSubmodules.length === 0 && submoduleItems.length > 0) setSubmoduleItems([]);
  const [triaged, setTriaged] = useState<Triaged | null>(null);
  const [savingTriage, setSavingTriage] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [nodeId, setNodeId] = useState("");
  const [threatFocus, setThreatFocus] = useState<ThreatFocus | null>(null);
  const [diagramTarget, setDiagramTarget] = useState<string | null>(null);
  const [scan, setScan]= useState(0);
  const [refreshing, startRefresh]= useTransition();

  const closeTriage = useCallback(() => {
    setTriaged(null);
    setTriageError(null);
  }, []);
  const activeNodeId = risks.some((r) => r.node.id === nodeId) ? nodeId : (risks[0]?.node.id ?? "");

  const base = saved ? saved.base : `/repositories/${repoSlug(analysis.repository)}`;
  const canvasUrl = `${base}/dfd?branch=${encodeURIComponent(branch)}${submodules ? "&submodules=1" : ""}`;

  const backToHistory = shared?.latest ? null : saved?.historyHref;
  const scanning= !isDemo && (refreshing || stride.status === "loading" || status === "loading");

  function scanNow() {
    if (isDemo) {
      notify("This is a demo repository, so there is nothing to scan.");
      return;
    }
    forgetDfd(analysis.repository, scope);
    liveDfd.retry();
    stride.refetch();
    refetch();
    setScan((n) => n + 1);
    startRefresh(() => router.refresh());
    notify("Scanning the repository again.");
  }

  function selectTab(next: Tab) {
    router.replace(`${pathname}?tab=${next}`, { scroll: false });
  }

  async function saveReason(reason: string) {
    if (!triaged || savingTriage) return;
    setSavingTriage(true);
    setTriageError(null);
    try {
      if (triaged.framework === "STRIDE") await strideFalsePositives.mark(triaged.threat, reason);
      else await falsePositives.mark(triaged.threat, reason);
    } catch (error) {
      // Só a UI muda depois de o backend responder 201; em erro o modal continua aberto com o motivo escrito.
      const status = (error as { status?: number }).status;
      if (status === undefined || status >= 500) notify("Could not save the false positive. Try again.");
      setTriageError(error instanceof Error ? error.message : "Could not save the false positive.");
      console.error(`${triaged.framework} false-positive failed:`, error);
      return;
    } finally {
      setSavingTriage(false);
    }
    setTriaged(null);
    notify("Finding marked as false positive.");
  }

  async function undo(remove: () => Promise<void>) {
    try {
      await remove();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not undo. Try again.");
    }
  }
  const undoTriage = (falsePositive: LinddunFalsePositive) => undo(() => falsePositives.remove(falsePositive.id));
  const undoStrideTriage = (falsePositive: StrideFalsePositive) => undo(() => strideFalsePositives.remove(falsePositive.id));
  const triageLinddun = (threat: LinddunThreat) => setTriaged({ framework: "LINDDUN", threat });
  const triageStride = (threat: StrideThreat) => setTriaged({ framework: "STRIDE", threat });

  return (
    <>
      <main className="dashboard-main print:hidden!">
        {saved && (shared ? <SharedBanner saved={saved} shared={shared} /> : <SavedBanner saved={saved} />)}
        <DashboardHeader
          repository={analysis.repository}
          lastScanned={analysis.lastScanned}
          branches={analysis.branches}
          branch={branch}
          onBranchChange={setBranch}
          submodules={isDemo || saved ? undefined : { items: submoduleItems, enabled: submodules, onChange: setSubmodules }}
          historyHref={saved ? (saved.historyHref ?? undefined) : analysis.source === "git" ? `${base}/history` : undefined}
          onBack={() => router.push(backToHistory ?? "/repositories")}
          backLabel={backToHistory ? "Back to the history" : undefined}
          onScan={saved ? undefined : scanNow}
          scanning={scanning}
          onExport={anyLocked ? undefined : () => printReport(`${fileBaseName(analysis.repository)}-audit-report`)}
          exportWaiting={exportWaiting}
        />

        <Tabs
          value={tab}
          onValueChange={(next) => {
            // mudar de separador à mão larga o que se trazia do outro
            setThreatFocus(null);
            setDiagramTarget(null);
            selectTab(next as Tab);
          }}
          activationMode="manual"
        >
          <TabsList className="dashboard-tabs" aria-label="Dashboard analysis sections">
            {TABS.map(({ id, label }) => (
              <TabsTrigger key={id} value={id} className="dashboard-tab" data-locked={locked[id] || undefined}>
                {locked[id] && <Icon name="lock" size={14} />}{label}{locked[id] && <span className="sr-only"> (locked)</span>}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="dashboard-tab-content">
            <TabsContent value="threats" className="dashboard-tab-panel">
              {locked.threats && <LockedPanel />}
              {saved && !saved.dfd && !locked.threats && <NotAvailableCard title="Threat Modeling" reason="The diagram could not be built when this analysis was saved, so there is nothing to find threats in." />}
              {/* O STRIDE e o LINDDUN são independentes: se um falhar, o outro mostra-se na mesma */}
              {analyzed && stride.status === "error" && (
                <div className="dfd-state dfd-state-error m-6" role="alert">
                  <Icon name="warning" size={22} />
                  <div>
                    <strong>Could not run STRIDE analysis</strong>
                    <span>{stride.error}</span>
                  </div>
                  <button type="button" className="button button-outline" onClick={stride.refetch}>
                    Try again
                  </button>
                </div>
              )}
              {analyzed && (
                stride.status === "loading" && status === "loading" ? (
                  <LoadingPanel
                    title="Analyzing threats"
                    detail="Evaluating security and privacy threats…"
                  />
                ) : status === "loading" && !report ? (
                  <div className="threat-report-view">
                    <section className="formal-report-section" aria-label="Threat Modeling">
                      <div style={{ padding: "48px 24px", textAlign: "center" }}>
                        <p style={{ fontWeight: 600, marginBottom: "8px" }}>Analyzing privacy and architectural threats…</p>
                        <p style={{ fontSize: "14px", opacity: 0.7 }}>Running LINDDUN privacy analysis on {analysis.repository}…</p>
                      </div>
                    </section>
                  </div>
                ) : status === "error" && !report ? (
                  <div className="threat-report-view">
                    <section className="formal-report-section" aria-label="Threat Modeling">
                      <div style={{ padding: "48px 24px", textAlign: "center" }}>
                        <p style={{ fontWeight: 600, color: "#be123c", marginBottom: "8px" }}>
                          {error}
                        </p>
                        <button type="button" className="threat-report-action" onClick={refetch}>
                          Retry analysis
                        </button>
                      </div>
                    </section>
                  </div>
                ) : (
                  <ThreatsTab
                    analysis={effectiveAnalysis}
                    strideReport={stride.report}
                    linddunReport={report}
                    risks={risks}
                    focus={threatFocus}
                    onClearFocus={() => setThreatFocus(null)}
                    falsePositives={falsePositives.byThreat}
                    onTriage={triageLinddun}
                    onUndoTriage={undoTriage}
                    strideFalsePositives={strideFalsePositives.byThreat}
                    onTriageStride={triageStride}
                    onUndoStrideTriage={undoStrideTriage}
                    onShowInDiagram={(findingId) => {
                      setDiagramTarget(findingId);
                      selectTab("dfd");
                    }}
                  />
                )
              )}
              {isDemo && (
                <ThreatsTab
                  analysis={effectiveAnalysis}
                  linddunReport={report}
                  risks={risks}
                  falsePositives={falsePositives.byThreat}
                  onTriage={triageLinddun}
                  onUndoTriage={undoTriage}
                />
              )}
            </TabsContent>
            <TabsContent value="dfd" className="dashboard-tab-panel">
              {locked.dfd ? (
                <LockedPanel />
              ) : saved && !saved.dfd ? (
                <NotAvailableCard title="Inferred Architecture and Data Flow Diagram" reason="The diagram could not be built when this analysis was saved, so only the Git statistics were kept." />
              ) : (
                <DfdTab
                  key={`${scan}${scopeSuffix(scope)}`}
                  repository={analysis.repository}
                  demoModel={effectiveAnalysis.dfd}
                  liveDfd={isDemo ? undefined : liveDfd}
                  findings={effectiveFindings}
                  strideReport={stride.report}
                  linddunReport={report}
                  nodeId={activeNodeId}
                  onSelectNode={setNodeId}
                  targetFinding={diagramTarget}
                  onEdit={() => router.push(canvasUrl)}
                />
              )}
            </TabsContent>
            <TabsContent value="team" className="dashboard-tab-panel">
              {locked.team ? <LockedPanel /> : <TeamTab analysis={effectiveAnalysis} />}
            </TabsContent>
          </div>
        </Tabs>
      </main>

      {triaged && (
        <FalsePositiveModal
          label={`${triaged.threat.title}: ${triaged.threat.component_name}`}
          initialReason=""
          saving={savingTriage}
          error={triageError}
          onClose={closeTriage}
          onSave={saveReason}
        />
      )}

      {!anyLocked && <DashboardReportDocument
        analysis={effectiveAnalysis}
        branch={branch}
        stride={isDemo ? undefined : { status: stride.status, report: reportStride, error: stride.error }}
        linddun={isDemo ? undefined : { status, report: reportLinddun, error }}
        dfd={reportDfd}
        dismissed={{ stride: (stride.report?.threats.length ?? 0) - (reportStride?.threats.length ?? 0), linddun: (report?.threats.length ?? 0) - (reportLinddun?.threats.length ?? 0) }}
      />}
      {/* Guarda a análise no histórico (só repositórios reais; não desenha nada) */}
      {analysis.source === "git" && !saved && !scope && <AnalysisRecorder repository={analysis.repository} commit={analysis.commit} />}
    </>
  );
}
