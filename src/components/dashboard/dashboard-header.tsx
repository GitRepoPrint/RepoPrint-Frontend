"use client";

import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { reasonText } from "@/lib/dfd/scope";
import type { SubmoduleInfo } from "@/lib/dfd/scope";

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
  /** Os submódulos do repositório e se a análise os inclui. Sem submódulos não há interruptor. */
  submodules?: { items: SubmoduleInfo[]; enabled: boolean; onChange: (enabled: boolean) => void };
  /** O que diz o botão de voltar (onde vai depende de quem mostra o dashboard). */
  backLabel?: string;
  /** Sem isto não há relatório: falta acesso a parte da análise. */
  onExport?: () => void;
  /** Ainda falta alguma análise: o relatório sairia incompleto, por isso o botão fica desligado. */
  exportWaiting?: boolean;
};

export function DashboardHeader(p: DashboardHeaderProps) {
  return (
    <div className="dashboard-heading">
      <div className="dashboard-heading-primary">
        {/* uma só linha: repositório e branch à esquerda; quando foi analisado, o histórico e as ações à direita */}
        <div className="dashboard-heading-title">
          <h1 className="dashboard-repository-title">
            <button type="button" className="dashboard-back-button" aria-label={p.backLabel ?? "Back to repositories"} title={p.backLabel ?? "Back to repositories"} onClick={p.onBack}>
              <Icon name="arrow" size={18} />
            </button>
            <Icon name="github" size={25} /> <span>{p.repository}</span>
          </h1>
          <div className="dashboard-controls">
            <div className="dropdown-wrap">
              <DropdownMenu>
                {/* um nome de branch comprido é cortado com "…" (o completo fica no title e no menu) para não partir a linha */}
                <DropdownMenuTrigger className="branch-button" title={p.branch} aria-label={`Branch: ${p.branch}`}>
                  <Icon name="branch" size={14} /> <span className="branch-name">{p.branch}</span> <Icon name="chevron" size={13} />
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
            {p.submodules && p.submodules.items.length > 0 && <SubmoduleToggle {...p.submodules} />}
          </div>
        </div>
        <div className="dashboard-heading-actions">
          <div className="dashboard-action-buttons">
            <div className="scan-action">
              {/* quando foi analisado e as análises anteriores ficam juntos: as duas coisas são sobre o histórico */}
              <span className="scan-meta">
                <span className="scan-time">Last scanned {p.lastScanned}</span>
                {p.historyHref && (
                  <Link href={p.historyHref} className="scan-history-link"><Icon name="clock" size={14} /> Analysis history</Link>
                )}
              </span>
              {p.onScan && <button type="button" className="button button-primary scan-now" onClick={p.onScan} disabled={p.scanning} aria-busy={p.scanning || undefined}><Icon name="bolt" size={16} /> Scan Now</button>}
            </div>
            {p.onExport && <button
              type="button"
              className="button button-outline export-report"
              onClick={p.onExport}
              disabled={p.exportWaiting}
              aria-busy={p.exportWaiting || undefined}
              title={p.exportWaiting ? "The report can be exported when the analyses finish" : undefined}
            >
              <Icon name="download" size={17} /> Export PDF Report
            </button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function SubmoduleToggle({ items, enabled, onChange }: NonNullable<DashboardHeaderProps["submodules"]>) {
  const skipped= items.filter((item) => !item.analyzed && item.reason);
  const read= items.filter((item) => item.analyzed).length;
  const detail= skipped.map((item) => `${item.path}: ${reasonText(item.reason)}`).join("\n");
  return (
    <label className="submodule-toggle" title={enabled ? detail : undefined}>
      <Checkbox checked={enabled} onCheckedChange={(value) => onChange(value === true)} />
      <span>Analyze submodules</span>
      <span className="submodule-count">{enabled ? `${read} of ${items.length} read` : String(items.length)}</span>
    </label>
  );
}
