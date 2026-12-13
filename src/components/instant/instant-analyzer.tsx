"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { InstantReportDocument } from "@/components/report/instant-report-document";
import { reportDfdFromGraph } from "@/components/report/report-dfd";
import type { ReportDfd } from "@/components/report/report-dfd";
import { useToast } from "@/components/ui/toast";
import { useAnalysisDfd } from "@/hooks/use-analysis-dfd";
import { cachedMessage } from "@/lib/activity-notes";
import { errorMessage } from "@/lib/api/errors";
import { analyzeInstant } from "@/lib/api/instant";
import { parseGithubRepository } from "@/lib/api/repositories";
import type { InstantReport as Report } from "@/lib/api/types";
import { repositoryLinddunFindings, useLinddun } from "@/linddun";
import { repositoryStrideFindings, useStride } from "@/stride";
import { InstantForm } from "./instant-form";
import { InstantReport } from "./instant-report";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; report: Report };

// `children` é a parte estática do hero (título e subtítulo), renderizada no servidor.
export function InstantAnalyzer({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "idle" });
  const { notify } = useToast();
  // sobre o DFD do code-to-dfd, como com login
  const stride = useStride(state.status === "done" ? state.report.repository : "", { code: true });
  const linddun = useLinddun(state.status === "done" ? state.report.repository : "", { code: true });
  // O mesmo DFD que os motores analisaram (loadDfd partilha os pedidos), para o relatório em PDF
  const analysisDfd = useAnalysisDfd(state.status === "done" ? state.report.repository : "");
  const reportDfd = useMemo<ReportDfd | undefined>(() => {
    if (analysisDfd.status === "idle") return undefined;
    if (analysisDfd.status === "loading") return { status: "loading" };
    if (analysisDfd.status === "error" || !analysisDfd.graph) return { status: "error", message: analysisDfd.error ?? "The diagram could not be inferred." };
    const findings = [...repositoryStrideFindings(stride.report), ...repositoryLinddunFindings(linddun.report)];
    return reportDfdFromGraph(analysisDfd.graph, { strideReport: stride.report, linddunReport: linddun.report, findings });
  }, [analysisDfd.status, analysisDfd.graph, analysisDfd.error, stride.report, linddun.report]);

  // Como no dashboard: o PDF é o que há no momento, por isso espera-se pelas análises (uma que falhou conta como acabada)
  const exportWaiting = stride.status === "loading" || linddun.status === "loading" || reportDfd?.status === "loading";

  async function run(input: string) {
    const trimmed = input.trim();
    const repository = trimmed ? parseGithubRepository(trimmed) : null;
    if (!repository) {
      notify("Enter a valid public GitHub repository URL.");
      return; // como no mockup: o estado atual mantém-se
    }
    const previous = state;
    setState({ status: "loading" });
    try {
      const report= await analyzeInstant(repository);
      setState({ status: "done", report });
      if (report.activity.cached) notify(cachedMessage(report.activity));
    } catch (error) {
      // Rede em baixo, timeout ou resposta de erro do backend: não fica preso em "loading".
      // Volta ao que estava antes (o relatório anterior, se existia) e avisa o utilizador.
      console.error("Instant analysis failed", error);
      setState(previous);
      notify(errorMessage(error, "The analysis failed. Please try again."));
    }
  }

  return (
    <>
      <main className="landing-main print:hidden!">
        <div className="ambient ambient-one" />
        <div className="ambient ambient-two" />
        <div className="hero-content">
          {children}
          <InstantForm loading={state.status === "loading"} onSubmit={run} />
        </div>

        {state.status === "loading" && (
          <div className="analysis-loading" role="status">
            <span className="analysis-spinner large" />
            <div>
              <strong>Analyzing repository</strong>
              <span>Reading the Git activity from GitHub...</span>
            </div>
          </div>
        )}

        {state.status === "done" && <InstantReport report={state.report} strideResult={stride} linddunResult={linddun} analysisGraph={analysisDfd.graph} exportWaiting={exportWaiting} />}
      </main>

      {/* Escondido no ecrã e mostrado só na impressão (classes Tailwind dentro do próprio componente) */}
      {state.status === "done" && <InstantReportDocument report={state.report} stride={stride} linddun={linddun} dfd={reportDfd} />}
    </>
  );
}
