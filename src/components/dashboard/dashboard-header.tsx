"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
  /** Há uma análise a correr: o botão fica desligado até acabar. */
  scanning?: boolean;
  /** O que diz o botão de voltar (onde vai depende de quem mostra o dashboard). */
  backLabel?: string;
  onExport: () => void;
};

export function DashboardHeader(p: DashboardHeaderProps) {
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
              {p.onScan && <button type="button" className="button button-primary scan-now" onClick={p.onScan} disabled={p.scanning} aria-busy={p.scanning || undefined}><Icon name="bolt" size={16} /> Scan Now</button>}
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
        {p.historyHref && (
          <Button asChild variant="outline">
            <Link href={p.historyHref}><Icon name="clock" size={16} /> Analysis history</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
