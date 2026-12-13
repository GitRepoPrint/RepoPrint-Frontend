"use client";

import { useMemo, useState } from "react";
import { matchesQuery, ThreatPager, ThreatSearch, useThreatSearch } from "@/components/threats/threat-list-controls";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { catalog } from "@/stride/engine/engine";
import { STRIDE_CATEGORIES } from "@/stride/engine/types";
import type { StrideReport, StrideThreat } from "@/stride/engine/types";
import type { StrideFalsePositive } from "@/stride/false-positives/api";
import { evidenceText, findingId, groupByRule, placeOf, STRIDE_LEVELS, threatKey } from "@/stride/findings";
import type { StrideGroup } from "@/stride/findings";
import { StrideGroupRow } from "./stride-group-row";

/** Só as ameaças de um componente do diagrama: as que vieram com ele. */
export interface ThreatFocus {
  label: string;
  findingIds: string[];
}

type Props = {
  report: StrideReport;
  falsePositives?: ReadonlyMap<string, StrideFalsePositive>;
  /** Sem isto (análise sem login) não há ações. */
  onTriage?: (threat: StrideThreat) => void;
  onUndo?: (falsePositive: StrideFalsePositive) => void;
  onShowInDiagram?: (findingId: string) => void;
  focus?: ThreatFocus | null;
  onClearFocus?: () => void;
};

const PER_PAGE = 10;
const ALL = "all";

/** O texto em que a pesquisa procura, num sítio afetado: o da regra e o do sítio. */
const searchText = (t: StrideThreat, names?: Record<string, string>) => {
  const { name, detail } = placeOf(t, names);
  return [t.category, t.threat_id, t.title, t.severity, t.description, t.mitigation, ...t.references, name, detail, t.component_name, t.file_path, ...t.evidence.map(evidenceText)]
    .filter(Boolean)
    .join(" ");
};

type Searchable = { group: StrideGroup; text: string };
const groupText = (item: Searchable) => item.text;

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** Resultado da análise STRIDE: uma linha por vulnerabilidade, com os sítios afetados lá dentro. */
export function StrideResults({ report, falsePositives = new Map(), onTriage, onUndo, onShowInDiagram, focus, onClearFocus }: Props) {
  const { names } = report;
  const [severity, setSeverity] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [type, setType] = useState(ALL);

  const active = report.threats.filter((t) => !falsePositives.has(threatKey(t)));
  const dismissed = report.threats.filter((t) => falsePositives.has(threatKey(t)));
  const focusIds = focus ? new Set(focus.findingIds) : null;
  const inFocus = focusIds ? active.filter((t) => focusIds.has(findingId(t))) : active;
  const groups = groupByRule(inFocus);
  const unverified = inFocus.filter((t) => t.verification === "unverified").length;

  const searchable = useMemo<Searchable[]>(
    () =>
      groups
        .filter(({ rule }) => (severity === ALL || rule.severity === severity) && (category === ALL || rule.category === category) && (type === ALL || rule.finding_type === type))
        .map((group) => ({ group, text: group.threats.map((t) => searchText(t, names)).join(" ") })),
    // os grupos saem destes: refazê-los a cada render voltava a filtrar tudo
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [report, falsePositives, focus, severity, category, type],
  );
  const search = useThreatSearch(searchable, groupText, PER_PAGE);
  const filtered = severity !== ALL || category !== ALL || type !== ALL || search.query !== "";

  const change = (set: (value: string) => void) => (value: string) => {
    set(value || ALL);
    search.setPage(1);
  };
  const clearFilters = () => {
    setSeverity(ALL);
    setCategory(ALL);
    setType(ALL);
    search.setQuery("");
  };
  const placesOf = (group: StrideGroup) => {
    if (!search.query.trim()) return group.threats;
    const found = group.threats.filter((t) => matchesQuery(searchText(t, names), search.query));
    // termos espalhados por sítios diferentes: a regra apanha-se, mas nenhum sítio sozinho
    return found.length ? found : group.threats;
  };

  return (
    <div className="flex flex-col gap-3 [--muted-foreground:var(--c-text-2)] [&>.threat-report-pager]:mt-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 min-w-0 flex-1 basis-80 text-[13px] text-muted-foreground">
          <strong className="text-foreground">{plural(groups.length, "threat")}</strong> in {plural(inFocus.length, "place")}.{" "}
          {report.scope === "code"
            ? "Based on the source code and configuration."
            : "Configuration only: quick analysis based on configuration files, threats that only show in the code are not detected."}
        </p>
        {active.length > 0 && <ThreatSearch value={search.query} onChange={search.setQuery} label="Search STRIDE threats" />}
      </div>

      {focus && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span>Showing the threats of <strong>{focus.label}</strong>.</span>
          <Button type="button" variant="outline" size="sm" onClick={onClearFocus}><Icon name="close" size={12} /> Show all components</Button>
        </div>
      )}

      {unverified > 0 && (
        <Alert variant="warn">
          <Icon name="info" size={16} />
          <AlertDescription>
            {unverified === inFocus.length ? "None of these is confirmed" : `${unverified} of ${inFocus.length} are not confirmed`}: the diagram does not say
            whether the control exists, so the severity is the one the threat would have if confirmed.
          </AlertDescription>
        </Alert>
      )}

      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" value={severity} onValueChange={change(setSeverity)} className="threat-report-filter flex-wrap" aria-label="Filter by severity">
            {[ALL, ...STRIDE_LEVELS].map((level) => {
              const n = level === ALL ? groups.length : groups.filter((g) => g.rule.severity === level).length;
              if (n === 0) return null;
              return (
                <ToggleGroupItem key={level} value={level} className={severity === level ? "active" : undefined}>
                  {level === ALL ? "All" : level} <span>{n}</span>
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
          <Select value={category} onValueChange={change(setCategory)}>
            <SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All categories</SelectItem>
              {STRIDE_CATEGORIES.filter((c) => groups.some((g) => g.rule.category === c)).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={type} onValueChange={change(setType)}>
            <SelectTrigger aria-label="Filter by type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              <SelectItem value="vulnerability">Vulnerabilities</SelectItem>
              <SelectItem value="architectural_hardening">Hardening</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {search.matches.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-[13px] text-muted-foreground">
          <span>
            {active.length === 0 ? "No security threats detected automatically." : groups.length === 0 ? "No STRIDE threats for this component." : "No threats match these filters."}
          </span>
          {groups.length > 0 && filtered && <Button type="button" variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>}
        </div>
      ) : (
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[5.5rem] px-2 whitespace-normal md:w-44 md:px-3">{unverified === inFocus.length ? "Potential severity" : "Severity"}</TableHead>
              <TableHead>Threat</TableHead>
              {/* em ecrãs estreitos ficam com largura 0 (e não escondidas): a linha aberta ocupa 4 colunas */}
              <TableHead className="w-0 overflow-hidden p-0 md:w-52 md:px-3"><span className="hidden md:inline">Category</span></TableHead>
              <TableHead className="w-0 overflow-hidden p-0 md:w-40 md:px-3"><span className="hidden md:inline">Affected</span></TableHead>
            </TableRow>
          </TableHeader>
          {search.visible.map(({ group }) => (
            <StrideGroupRow key={group.threatId} group={group} places={placesOf(group)} names={names} onTriage={onTriage} onShowInDiagram={onShowInDiagram} />
          ))}
        </Table>
      )}
      <ThreatPager page={search.page} pageCount={search.pageCount} start={search.start} shown={search.visible.length} total={search.matches.length} onPage={search.setPage} />

      {dismissed.length > 0 && (
        <details>
          <summary><strong>Marked as false positive ({dismissed.length})</strong></summary>
          <ul>
            {dismissed.map((t) => {
              const mark = falsePositives.get(threatKey(t))!;
              return (
                <li key={threatKey(t)}>
                  [{t.threat_id}] {t.title}: {placeOf(t, names).name}
                  {mark.reason && <span className="threat-report-context"> {mark.reason}</span>}{" "}
                  {onUndo && <button type="button" className="threat-report-action" onClick={() => onUndo(mark)}>Undo</button>}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      <p className="m-0 mt-1 text-xs text-muted-foreground">
        Rules: RepoPrint STRIDE catalog ({catalog.version}). Severity follows the OWASP Risk Rating Methodology (likelihood × impact), with the
        values published by MITRE CAPEC or the OWASP API Security Top 10 for each rule.
      </p>
    </div>
  );
}
