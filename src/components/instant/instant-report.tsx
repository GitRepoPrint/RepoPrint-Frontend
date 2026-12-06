"use client";

import { useRouter } from "next/navigation";
import { RequestLog } from "@/components/dev/request-log";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/lib/auth/auth-provider";
import { fileBaseName } from "@/lib/download";
import { printReport } from "@/lib/print";
import type { InstantReport as Report } from "@/lib/api/types";
import { LinddunResults } from "@/linddun/components/linddun-results";
import type { UseLinddunResult } from "@/linddun";
import { ActivityCard } from "./activity-card";
import { UnavailableFrameworkCard, UnavailablePanel } from "./unavailable-card";

export function InstantReport({
  report,
  linddunResult,
}: {
  report: Report;
  linddunResult?: UseLinddunResult;
}) {
  const router = useRouter();
  const { authenticated } = useAuth();

  const linddunReport = linddunResult?.report ?? null;
  const linddunStatus = linddunResult?.status ?? "idle";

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
          <button type="button" className="button button-outline" onClick={() => printReport(`${fileBaseName(report.repository)}-audit-report`)}>
            <Icon name="download" size={16} /> Download Report
          </button>
        </div>
      </div>

      <div className="framework-cards">
        <UnavailableFrameworkCard label="THREAT MODELING · STRIDE" icon="warning" iconTone="red" />
        {linddunReport ? (
          <section className="report-panel framework-card">
            <div className="report-kpi-label">
              <span className="report-kpi-icon orange"><Icon name="lock" size={17} /></span> PRIVACY · LINDDUN / GDPR
            </div>
            <div className="report-kpi-value">{linddunReport.summary.total_findings} <small>Findings</small></div>
            <div className="report-kpi-foot">
              {Object.entries(linddunReport.summary.by_category)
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
              <summary aria-label="PRIVACY · LINDDUN / GDPR: show breakdown by category">
                <span className="report-kpi-detail">Breakdown by category</span>
                <span className="disclosure-pill"><span className="disclosure-icon"><Icon name="chevron" size={16} /></span></span>
              </summary>
              <ul className="category-chart-list">
                {Object.entries(linddunReport.summary.by_category).map(([cat, count]) => {
                  const max = Math.max(1, ...Object.values(linddunReport.summary.by_category));
                  return (
                    <li key={cat} className={count === 0 ? "is-empty" : undefined}>
                      <span className="category-chart-label">{cat}</span>
                      <span className="category-chart-track" aria-hidden="true">
                        <span className="category-chart-bar linddun" style={{ width: `${(count / max) * 100}%` }} />
                      </span>
                      <span className="category-chart-count">{count}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          </section>
        ) : linddunStatus === "loading" ? (
          <section className="report-panel framework-card">
            <div className="report-kpi-label">
              <span className="report-kpi-icon orange"><Icon name="lock" size={17} /></span> PRIVACY · LINDDUN / GDPR
            </div>
            <div className="report-kpi-value">... <small>Findings</small></div>
            <div className="report-kpi-foot">Analyzing privacy threats…</div>
          </section>
        ) : (
          <UnavailableFrameworkCard label="PRIVACY · LINDDUN / GDPR" icon="lock" iconTone="orange" />
        )}

        <ActivityCard activity={report.activity} />
      </div>

      <section className="report-panel architecture-panel dfd-area">
        <div className="report-panel-heading">
          <div>
            <span className="section-kicker">SEMI-AUTOMATED DFD</span>
            <h3>Architecture preview</h3>
          </div>
          <span className="schema-preview">DFD · PREVIEW</span>
        </div>
        <UnavailablePanel message="The code of this repository has not been analyzed, so there is no diagram to show." />
      </section>

      <section className="report-panel threats-panel findings-area">
        <div className="report-panel-heading">
          <div>
            <span className="section-kicker">THREATS &amp; PRIVACY BREAKDOWN</span>
            <h3>Findings</h3>
          </div>
          <span className="findings-count">
            {linddunReport ? `${String(linddunReport.summary.total_findings).padStart(2, "0")} FINDINGS` : "N/A FINDINGS"}
          </span>
        </div>

        {linddunReport ? (
          <LinddunResults report={linddunReport} />
        ) : linddunStatus === "loading" ? (
          <div className="repo-empty">
            <span className="analysis-spinner large" style={{ margin: "0 auto 12px" }} />
            <strong>Analyzing privacy threats</strong>
            <p>Evaluating LINDDUN GO rules for {report.repository}…</p>
          </div>
        ) : linddunStatus === "error" ? (
          <div className="repo-empty">
            <strong>Threat analysis unavailable</strong>
            <p>{linddunResult?.error}</p>
            <button type="button" className="button button-outline" style={{ marginTop: "12px" }} onClick={linddunResult?.refetch}>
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
