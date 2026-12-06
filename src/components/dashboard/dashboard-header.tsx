"use client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import type { ScanSummary } from "@/lib/api/types";

type DashboardHeaderProps = {
  repository: string;
  lastScanned: string;
  branches: string[];
  branch: string;
  onBranchChange: (branch: string) => void;
  scans: ScanSummary[];
  scanId: string;
  onScanChange: (id: string) => void;
  onBack: () => void;
  onScan: () => void;
  onExport: () => void;
};

export function DashboardHeader(p: DashboardHeaderProps) {
  return (
    <div className="dashboard-heading">
      <div className="dashboard-heading-primary">
        <h1 className="dashboard-repository-title">
          <button type="button" className="dashboard-back-button" aria-label="Back to repositories" title="Back to repositories" onClick={p.onBack}>
            <Icon name="arrow" size={18} />
          </button>
          <Icon name="github" size={25} /> <span>{p.repository}</span>
        </h1>
        <div className="dashboard-heading-actions">
          <div className="dashboard-action-buttons">
            <div className="scan-action">
              <button type="button" className="button button-primary scan-now" onClick={p.onScan}><Icon name="spark" size={16} /> Scan Now</button>
              <span className="scan-time">Last scanned {p.lastScanned}</span>
            </div>
            <button type="button" className="button button-outline export-report" onClick={p.onExport}>
              <Icon name="download" size={17} /> Export PDF Report
            </button>
          </div>
        </div>
      </div>
      <div className="dashboard-controls">
        <div className="dropdown-wrap">
          <DropdownMenu>
            <DropdownMenuTrigger className="branch-button">
              <Icon name="branch" size={14} /> {p.branch} <Icon name="chevron" size={13} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[190px]">
              {p.branches.map((item) => (
                <DropdownMenuItem key={item} onSelect={() => p.onBranchChange(item)}>
                  {item}{p.branch === item && <Icon name="check" size={14} />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="analysis-history-controls">
          <label>
            <span>Analysis history</span>
            <select aria-label="Recent analysis history" value={p.scanId} onChange={(event) => p.onScanChange(event.target.value)}>
              {p.scans.length ? p.scans.map((scan) => <option key={scan.id} value={scan.id}>{scan.label}</option>) : <option value="">Not available</option>}
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}
