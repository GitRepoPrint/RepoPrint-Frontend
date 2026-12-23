"use client";

import { useId, useMemo, useState } from "react";
import { ThreatPager, ThreatSearch, useThreatSearch } from "@/components/threats/threat-list-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { Icon } from "@/components/ui/icon";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { catalog } from "@/linddun/engine/engine";
import { LINDDUN_CATEGORIES } from "@/linddun/engine/types";
import type { LinddunEvidence, LinddunReport, LinddunReview, LinddunThreat } from "@/linddun/engine/types";
import { MarkAuthor } from "@/components/threats/mark-author";
import type { LinddunFalsePositive } from "@/linddun/false-positives/api";
import { DETECTED_MEANS, evidenceText, reviewWithHints, threatKey } from "@/linddun/findings";
import { cn } from "@/lib/utils";

type Props = {
  report: LinddunReport;
  falsePositives?: ReadonlyMap<string, LinddunFalsePositive>;
  /** Sem isto (análise sem login) não há ações. */
  onTriage?: (threat: LinddunThreat) => void;
  onUndo?: (falsePositive: LinddunFalsePositive) => void;
};

/**
 * Uma linha da tabela: uma ameaça detetada, ou uma carta para rever com pistas no repositório.
 * As cartas sem pistas não se mostram: são só as perguntas genéricas do baralho.
 */
type Row = { kind: "detected"; threat: LinddunThreat } | { kind: "review"; review: LinddunReview };
type Status = "all" | Row["kind"];

const PER_PAGE = 10;
const ALL = "all";
const EVIDENCE_SHOWN = 5;

const STATUSES: { value: Status; label: string }[] = [
  { value: "all", label: "All" },
  { value: "detected", label: "Detected" },
  { value: "review", label: "Needs review" },
];

const rowKey = (row: Row) => (row.kind === "detected" ? threatKey(row.threat) : `review:${row.review.card.id}`);
const categoryOf = (row: Row) => (row.kind === "detected" ? row.threat.category : row.review.card.category);

/** O texto em que a pesquisa procura: tudo o que a linha mostra, aberta ou fechada. */
const searchText = (row: Row) => {
  if (row.kind === "detected") {
    const t = row.threat;
    return [t.category, t.threat_id, t.title, t.component_name, t.hotspot, ...t.threat_sources, t.description, ...t.evidence.map(evidenceText)].join(" ");
  }
  const { card, hints } = row.review;
  return [card.category, card.id, card.title, card.hotspot, ...card.threat_sources, card.description, ...card.elicitation_questions, ...hints.map(evidenceText)].join(" ");
};

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** O título de cada bloco da linha aberta, como no STRIDE. */
function Label({ children }: { children: string }) {
  return <dt className="mb-1 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">{children}</dt>;
}

function EvidenceList({ items }: { items: LinddunEvidence[] }) {
  const [all, setAll] = useState(false);
  const texts = [...new Set(items.map(evidenceText))];
  if (texts.length === 0) return <span className="text-muted-foreground">No evidence recorded</span>;
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <ul className="m-0 flex w-full list-none flex-col gap-1 p-0">
        {(all ? texts : texts.slice(0, EVIDENCE_SHOWN)).map((text) => (
          <li key={text} className="font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">{text}</li>
        ))}
      </ul>
      {texts.length > EVIDENCE_SHOWN && (
        <Button type="button" variant="link" size="sm" className="h-auto px-0" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show less" : `+${texts.length - EVIDENCE_SHOWN} more`}
        </Button>
      )}
    </div>
  );
}

/** Uma ameaça detetada ou uma carta para rever: a linha que resume e, ao abrir, tudo o que a carta e o repositório dizem. */
function LinddunRow({ row, onTriage }: { row: Row; onTriage?: (threat: LinddunThreat) => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const detected = row.kind === "detected";
  const card = detected ? { ...row.threat, id: row.threat.threat_id } : row.review.card;
  const affected = detected ? row.threat.component_name : "Not tied to one component";

  return (
    <Collapsible asChild open={open}>
      <tbody className="border-b border-border">
        <TableRow className="cursor-pointer border-b-0" onClick={() => setOpen(!open)}>
          <TableCell className="px-2 align-top md:px-3">
            {detected ? <Badge variant="medium">Detected</Badge> : <Badge variant="outline" className="border-dashed">Needs review</Badge>}
          </TableCell>
          <TableCell className="align-top">
            <button type="button" className="flex cursor-pointer items-start gap-2 border-0 bg-transparent p-0 text-left font-[inherit] text-[13px] font-semibold text-inherit" aria-expanded={open} aria-controls={panelId}>
              <Icon name="chevron" size={14} className={cn("mt-0.5 shrink-0 transition-transform", !open && "-rotate-90")} />
              {card.title}
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-2 pl-[22px]">
              <span className="font-mono text-[11px] text-muted-foreground">{card.id}</span>
              <span className="text-xs text-muted-foreground md:hidden">· {card.category} · {affected}</span>
            </div>
          </TableCell>
          <TableCell className="overflow-hidden p-0 align-top text-xs text-muted-foreground md:p-3"><span className="hidden md:inline">{card.category}</span></TableCell>
          <TableCell className="overflow-hidden p-0 align-top text-xs text-muted-foreground md:p-3"><span className="hidden [overflow-wrap:anywhere] md:inline">{affected}</span></TableCell>
        </TableRow>
        <CollapsibleContent asChild>
          <tr id={panelId}>
            <td colSpan={4} className="px-2 pt-1 pb-4 md:pl-[calc(9rem+34px)]">
              {open && (
                <dl className="m-0 grid gap-3 text-[13px] md:grid-cols-2">
                  <div className="md:col-span-2">
                    <Label>What it is</Label>
                    <dd className="m-0">{card.description}</dd>
                  </div>
                  <div>
                    <Label>Hotspot</Label>
                    <dd className="m-0"><Badge variant="outline">{card.hotspot}</Badge></dd>
                  </div>
                  <div>
                    <Label>Threat source</Label>
                    <dd className="m-0 flex flex-wrap gap-1.5">
                      {card.threat_sources.map((source) => <Badge key={source} variant="secondary">{source}</Badge>)}
                    </dd>
                  </div>
                  <div className="md:col-span-2">
                    {detected ? (
                      <>
                        <Label>Evidence</Label>
                        <dd className="m-0"><EvidenceList items={row.threat.evidence} /></dd>
                      </>
                    ) : (
                      <>
                        <Label>Signals found in the repository</Label>
                        <dd className="m-0 flex flex-col gap-1">
                          <span className="text-xs text-muted-foreground">Not enough to conclude on their own.</span>
                          <EvidenceList items={row.review.hints} />
                        </dd>
                      </>
                    )}
                  </div>
                  {!detected && row.review.card.elicitation_questions.length > 0 && (
                    <div className="md:col-span-2">
                      <Label>{`${plural(row.review.card.elicitation_questions.length, "question")} to answer`}</Label>
                      <dd className="m-0">
                        <ol className="m-0 flex list-decimal flex-col gap-1 pl-5">
                          {row.review.card.elicitation_questions.map((q) => <li key={q}>{q}</li>)}
                        </ol>
                      </dd>
                    </div>
                  )}
                  {detected && onTriage && (
                    <div className="md:col-span-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => onTriage(row.threat)}>Mark as False Positive</Button>
                    </div>
                  )}
                </dl>
              )}
            </td>
          </tr>
        </CollapsibleContent>
      </tbody>
    </Collapsible>
  );
}

/**
 * Resultado da análise LINDDUN com o aspeto do STRIDE: os mesmos campos da tabela LINDDUN (uma linha por ameaça
 * detetada ou por carta para rever com pistas), num resumo por linha que se abre para ver o resto.
 */
export function LinddunThreatTable({ report, falsePositives = new Map(), onTriage, onUndo }: Props) {
  const [status, setStatus] = useState<Status>(ALL);
  const [category, setCategory] = useState(ALL);

  const active = report.threats.filter((t) => !falsePositives.has(threatKey(t)));
  const dismissed = report.threats.filter((t) => falsePositives.has(threatKey(t)));
  const needsReview = reviewWithHints(report);
  const rows: Row[] = [
    ...active.map((threat) => ({ kind: "detected" as const, threat })),
    ...needsReview.map((review) => ({ kind: "review" as const, review })),
  ];

  const filteredRows = useMemo(
    () => rows.filter((row) => (status === ALL || row.kind === status) && (category === ALL || categoryOf(row) === category)),
    // as linhas saem destes: refazê-las a cada render voltava a filtrar tudo
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [report, falsePositives, status, category],
  );
  const search = useThreatSearch(filteredRows, searchText, PER_PAGE);
  const filtered = status !== ALL || category !== ALL || search.query !== "";

  const clearFilters = () => {
    setStatus(ALL);
    setCategory(ALL);
    search.setQuery("");
  };
  const counts: Record<Status, number> = { all: rows.length, detected: active.length, review: needsReview.length };

  return (
    <div className="flex flex-col gap-3 [--muted-foreground:var(--c-text-2)] [&>.threat-report-pager]:mt-0!">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 min-w-0 flex-1 basis-80 text-[13px] text-muted-foreground">
          <strong className="text-foreground">{plural(active.length, "privacy threat")} detected</strong>, {plural(needsReview.length, "card")} to review.
          {active.length > 0 && <> {DETECTED_MEANS}</>}
        </p>
        {rows.length > 0 && <ThreatSearch value={search.query} onChange={search.setQuery} label="Search LINDDUN threats" />}
      </div>

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            value={status}
            onValueChange={(value) => { setStatus((value || ALL) as Status); search.setPage(1); }}
            className="threat-report-filter flex-wrap"
            aria-label="Filter LINDDUN threats by status"
          >
            {STATUSES.map(({ value, label }) => (
              counts[value] > 0 || value === ALL ? (
                <ToggleGroupItem key={value} value={value} className={status === value ? "active" : undefined}>
                  {label} <span>{counts[value]}</span>
                </ToggleGroupItem>
              ) : null
            ))}
          </ToggleGroup>
          <Select value={category} onValueChange={(value) => { setCategory(value); search.setPage(1); }}>
            <SelectTrigger aria-label="Filter LINDDUN threats by category"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All categories</SelectItem>
              {LINDDUN_CATEGORIES.filter((c) => rows.some((row) => categoryOf(row) === c)).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {search.matches.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-[13px] text-muted-foreground">
          <span>
            {rows.length === 0
              ? "No privacy threats detected automatically and no cards with evidence to review."
              : search.query && filteredRows.length > 0
                ? <>No threats match &ldquo;{search.query}&rdquo;.</>
                : "No threats match these filters."}
          </span>
          {rows.length > 0 && filtered && <Button type="button" variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>}
        </div>
      ) : (
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[6.5rem] px-2 whitespace-normal md:w-36 md:px-3">Status</TableHead>
              <TableHead>Privacy threat</TableHead>
              {/* em ecrãs estreitos ficam com largura 0 (e não escondidas): a linha aberta ocupa 4 colunas */}
              <TableHead className="w-0 overflow-hidden p-0 md:w-44 md:px-3"><span className="hidden md:inline">Category</span></TableHead>
              <TableHead className="w-0 overflow-hidden p-0 md:w-52 md:px-3"><span className="hidden md:inline">Affected component</span></TableHead>
            </TableRow>
          </TableHeader>
          {search.visible.map((row) => <LinddunRow key={rowKey(row)} row={row} onTriage={onTriage} />)}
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
                  [{t.threat_id}] {t.title}: {t.component_name}
                  {mark.reason && <span className="threat-report-context"> {mark.reason}</span>}{" "}
                  <MarkAuthor mark={mark} />{" "}
                  {onUndo && mark.can_undo !== false && <button type="button" className="threat-report-action" onClick={() => onUndo(mark)}>Undo</button>}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      <p className="m-0 mt-1 text-xs text-muted-foreground">
        Cards: {catalog.attribution} ({catalog.version}), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">CC BY 4.0</a>. Detection rules by RepoPrint.
      </p>
    </div>
  );
}
