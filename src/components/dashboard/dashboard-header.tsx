"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

type DashboardHeaderProps = {
  repository: string;
  lastScanned: string;
  branches: string[];
  branch: string;
  onBranchChange: (branch: string) => void;
  /** Para onde vai "Analysis history". Sem endereço (repositórios de demonstração, que não têm histórico) o atalho não aparece. */
  historyHref?: string;
  onBack: () => void;
  /** Sem isto não há "Scan Now": uma análise guardada não tem nada para analisar outra vez. */
  onScan?: () => void;
  /** O que diz o botão de voltar (onde vai depende de quem mostra o dashboard). */
  backLabel?: string;
  onExport: () => void;
};

export function DashboardHeader(p: DashboardHeaderProps) {
  const [branchOpen, setBranchOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Fecha o menu ao clicar fora ou com Escape.
  useEffect(() => {
    if (!branchOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setBranchOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setBranchOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [branchOpen]);

  return (
    <div className="dashboard-heading">
      <div className="dashboard-heading-primary">
        <h1 className="dashboard-repository-title">
          <button type="button" className="dashboard-back-button" aria-label={p.backLabel ?? "Back to repositories"} title={p.backLabel ?? "Back to repositories"} onClick={p.onBack}>
            <Icon name="arrow" size={18} />
          </button>
          <Icon name="github" size={25} /> <span>{p.repository}</span>
        </h1>
        <div className="dashboard-heading-actions">
          <div className="dashboard-action-buttons">
            <div className="scan-action">
              {p.onScan && <button type="button" className="button button-primary scan-now" onClick={p.onScan}><Icon name="spark" size={16} /> Scan Now</button>}
              <span className="scan-time">Last scanned {p.lastScanned}</span>
            </div>
            <button type="button" className="button button-outline export-report" onClick={p.onExport}>
              <Icon name="download" size={17} /> Export PDF Report
            </button>
          </div>
        </div>
      </div>
      <div className="dashboard-controls">
        <div className="dropdown-wrap" ref={wrapRef}>
          <button type="button" className="branch-button" aria-haspopup="menu" aria-expanded={branchOpen} onClick={() => setBranchOpen((open) => !open)}>
            <Icon name="branch" size={14} /> {p.branch} <Icon name="chevron" size={13} />
          </button>
          {branchOpen && (
            <div className="dropdown-menu branch-menu" role="menu">
              {p.branches.map((item) => (
                <button key={item} type="button" role="menuitem" onClick={() => { p.onBranchChange(item); setBranchOpen(false); }}>
                  {item}{p.branch === item && <Icon name="check" size={14} />}
                </button>
              ))}
            </div>
          )}
        </div>
        {p.historyHref && (
          <Button asChild variant="outline">
            <Link href={p.historyHref}><Icon name="clock" size={16} /> Analysis history</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
