"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { AnalysisRecorder } from "@/components/history/analysis-recorder";
import { SavedBanner } from "@/components/history/saved-banner";
import { DashboardReportDocument } from "@/components/report/dashboard-report-document";
import { useToast } from "@/components/ui/toast";
import { repoSlug } from "@/lib/api/repositories";
import { risksByNode } from "@/lib/findings";
import { fileBaseName } from "@/lib/download";
import { printReport } from "@/lib/print";
import { useSavedAnalysis } from "@/lib/saved-analysis";
import type { Finding, RepositoryAnalysis } from "@/lib/api/types";
import { DashboardHeader } from "./dashboard-header";
import { DfdTab } from "./dfd-tab";
import { FalsePositiveModal } from "./false-positive-modal";
import { NotAvailableCard } from "./not-available-card";
import { TeamTab } from "./team-tab";
import { ThreatsTab } from "./threats-tab";

type Tab = "threats" | "dfd" | "team";

export const TABS: { id: Tab; label: string }[] = [
  { id: "threats", label: "Threat Modeling & Architectural Posture" },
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
  const tab: Tab = isTab(rawTab) ? rawTab : analysis.source === "git" ? "team" : "threats";
  const codeReason = "The code of this repository has not been analyzed, so there is nothing to show here.";

  const [branch, setBranch] = useState(analysis.defaultBranch);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [triaged, setTriaged] = useState<Finding | null>(null);
  const closeTriage = useCallback(() => setTriaged(null), []);
  const risks = useMemo(() => risksByNode(analysis.dfd, analysis.findings), [analysis]);
  const [nodeId, setNodeId] = useState(risks[0]?.node.id ?? "");

  const base = saved ? saved.base : `/repositories/${repoSlug(analysis.repository)}`;
  const canvasUrl = `${base}/dfd?branch=${encodeURIComponent(branch)}`;

  function selectTab(next: Tab) {
    router.replace(`${pathname}?tab=${next}`, { scroll: false });
  }

  function openNode(next: Tab, id: string) {
    setNodeId(id);
    selectTab(next);
  }

  function saveReason(reason: string) {
    if (!triaged) return;
    setReasons((current) => ({ ...current, [triaged.id]: reason }));
    setTriaged(null);
    notify("Finding marked as false positive.");
  }

  return (
    <>
      <main className="dashboard-main print:hidden!">
        {saved && <SavedBanner saved={saved} />}
        <DashboardHeader
          repository={analysis.repository}
          lastScanned={analysis.lastScanned}
          branches={analysis.branches}
          branch={branch}
          onBranchChange={setBranch}
          historyHref={saved ? saved.historyHref : analysis.source === "git" ? `${base}/history` : undefined}
          onBack={() => router.push(saved ? saved.historyHref : "/repositories")}
          backLabel={saved ? "Back to the history" : undefined}
          onScan={saved ? undefined : () => router.push(canvasUrl)}
          onExport={() => printReport(`${fileBaseName(analysis.repository)}-audit-report`)}
        />

        <nav className="dashboard-tabs" role="tablist" aria-label="Dashboard analysis sections">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              id={`${id}-tab`}
              type="button"
              className={`dashboard-tab ${tab === id ? "active" : ""}`}
              role="tab"
              aria-selected={tab === id}
              aria-controls={`${id}-panel`}
              onClick={() => selectTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="dashboard-tab-content">
          <div id={`${tab}-panel`} className="dashboard-tab-panel" role="tabpanel" aria-labelledby={`${tab}-tab`}>
            {tab === "threats" && analysis.source === "git" && <NotAvailableCard title="Threat Modeling and Architectural Posture" reason={codeReason} />}
            {tab === "threats" && analysis.source === "demo" && (
              <ThreatsTab
                analysis={analysis}
                risks={risks}
                nodeId={nodeId}
                reasons={reasons}
                onTriage={setTriaged}
                onSelectNode={setNodeId}
                onShowInDiagram={(id) => openNode("dfd", id)}
              />
            )}
            {tab === "dfd" && saved && !saved.dfd && (
              <NotAvailableCard title="Inferred Architecture and Data Flow Diagram" reason="The diagram could not be built when this analysis was saved, so only the Git statistics were kept." />
            )}
            {tab === "dfd" && !(saved && !saved.dfd) && (
              <DfdTab
                repository={analysis.repository}
                demoModel={analysis.dfd}
                findings={analysis.findings}
                nodeId={nodeId}
                onSelectNode={setNodeId}
                onOpenThreats={(id) => openNode("threats", id)}
                onEdit={() => router.push(canvasUrl)}
              />
            )}
            {tab === "team" && <TeamTab analysis={analysis} />}
          </div>
        </div>
      </main>

      {triaged && (
        <FalsePositiveModal finding={triaged} initialReason={reasons[triaged.id] ?? ""} onClose={closeTriage} onSave={saveReason} />
      )}

      <DashboardReportDocument analysis={analysis} branch={branch} />
      {/* Guarda a análise no histórico (só repositórios reais; não desenha nada) */}
      {analysis.source === "git" && !saved && <AnalysisRecorder repository={analysis.repository} commit={analysis.commit} />}
    </>
  );
}
