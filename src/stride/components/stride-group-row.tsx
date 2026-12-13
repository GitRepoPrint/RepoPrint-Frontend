"use client";

import { useId, useState } from "react";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TableCell, TableRow } from "@/components/ui/table";
import type { Level, StrideThreat } from "@/stride/engine/types";
import { evidenceText, findingId, placeOf, threatKey } from "@/stride/findings";
import type { StrideGroup } from "@/stride/findings";
import { cn } from "@/lib/utils";

const SEVERITY_BADGE = { Critical: "critical", High: "high", Medium: "medium", Low: "low" } as const satisfies Record<Level, string>;
/** Quantos sítios e quantas provas se mostram antes de se pedir o resto. */
const PLACES_SHOWN = 10;
const EVIDENCE_SHOWN = 3;

/** As referências CWE e CAPEC têm página no MITRE; as outras ficam como texto. */
function referenceUrl(reference: string): string | null {
  const match = /^(CWE|CAPEC)-(\d+)$/.exec(reference);
  return match ? `https://${match[1].toLowerCase()}.mitre.org/data/definitions/${match[2]}.html` : null;
}

export type PlaceActions = {
  names?: Record<string, string>;
  onTriage?: (threat: StrideThreat) => void;
  onShowInDiagram?: (findingId: string) => void;
};

function EvidenceList({ threat }: { threat: StrideThreat }) {
  const [all, setAll] = useState(false);
  const texts = [...new Set(threat.evidence.map(evidenceText))];
  if (texts.length === 0) return <span className="text-muted-foreground">No evidence recorded</span>;
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <ul className="m-0 flex w-full list-none flex-col gap-1 p-0">
        {(all ? texts : texts.slice(0, EVIDENCE_SHOWN)).map((text) => (
          <li key={text} title={text} className={cn("font-mono text-[11px] text-muted-foreground", all ? "[overflow-wrap:anywhere]" : "truncate")}>{text}</li>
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

function Place({ threat, mixed, names, onTriage, onShowInDiagram }: { threat: StrideThreat; mixed: boolean } & PlaceActions) {
  const { name, detail } = placeOf(threat, names);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-t border-border py-2.5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto]">
      <div className="flex min-w-0 flex-col items-start gap-1">
        <span className="text-[13px] font-medium [overflow-wrap:anywhere]">{name}</span>
        {detail && <span className="font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">{detail}</span>}
        {mixed && threat.verification === "confirmed" && <Badge variant="outline">Confirmed</Badge>}
      </div>
      {/* em ecrãs estreitos as provas ficam por baixo do caminho do componente: a barra distingue-as */}
      <div className="order-3 col-span-2 min-w-0 border-l-2 border-border pl-2 md:order-none md:col-span-1 md:border-l-0 md:pl-0"><EvidenceList threat={threat} /></div>
      {(onTriage || onShowInDiagram) && (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm" aria-label={`Actions for ${name}`}><Icon name="more" size={16} /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onShowInDiagram && <DropdownMenuItem onSelect={() => onShowInDiagram(findingId(threat))}>Show in diagram</DropdownMenuItem>}
            {onTriage && <DropdownMenuItem onSelect={() => onTriage(threat)}>Mark as False Positive</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

type Props = PlaceActions & {
  group: StrideGroup;
  /** Os sítios a mostrar: todos, ou os que a pesquisa apanhou. */
  places: StrideThreat[];
};

/** Uma vulnerabilidade: a linha que resume e, ao abrir, a explicação uma só vez e os sítios afetados. */
export function StrideGroupRow({ group, places, ...actions }: Props) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const panelId = useId();
  const { rule, threats } = group;
  const noun = rule.target_type === "data_flow" ? "flow" : "component";
  const count = `${threats.length} ${noun}${threats.length === 1 ? "" : "s"}`;
  const affected = places.length < threats.length ? `${places.length} of ${count} match` : count;
  const mixed = group.confirmed > 0 && group.confirmed < threats.length;
  const visible = all ? places : places.slice(0, PLACES_SHOWN);

  return (
    <Collapsible asChild open={open}>
      <tbody className="border-b border-border">
        <TableRow className="cursor-pointer border-b-0" onClick={() => setOpen(!open)}>
          <TableCell className="px-2 align-top md:px-3"><Badge variant={SEVERITY_BADGE[rule.severity]}>{rule.severity}</Badge></TableCell>
          <TableCell className="align-top">
            <button type="button" className="flex cursor-pointer items-start gap-2 border-0 bg-transparent p-0 text-left font-[inherit] text-[13px] font-semibold text-inherit" aria-expanded={open} aria-controls={panelId}>
              <Icon name="chevron" size={14} className={cn("mt-0.5 shrink-0 transition-transform", !open && "-rotate-90")} />
              {rule.title}
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-2 pl-[22px]">
              <span className="text-xs text-muted-foreground md:hidden">{rule.category} · {affected}</span>
              {group.confirmed > 0 && <Badge variant="outline">{group.confirmed} confirmed</Badge>}
            </div>
          </TableCell>
          <TableCell className="overflow-hidden p-0 align-top text-xs text-muted-foreground md:p-3"><span className="hidden md:inline">{rule.category}</span></TableCell>
          <TableCell className="overflow-hidden p-0 align-top text-xs text-muted-foreground md:p-3"><span className="hidden md:inline">{affected}</span></TableCell>
        </TableRow>
        <CollapsibleContent asChild>
          <tr id={panelId}>
            <td colSpan={4} className="px-2 pt-1 pb-4 md:pl-[calc(11rem+34px)]">
              {open && (
                <div className="flex flex-col gap-3">
                  <dl className="m-0 grid gap-3 text-[13px] md:grid-cols-2">
                    <div>
                      <dt className="mb-1 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">What it is</dt>
                      <dd className="m-0">{rule.description}</dd>
                    </div>
                    {rule.mitigation && (
                      <div>
                        <dt className="mb-1 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">How to fix</dt>
                        <dd className="m-0">{rule.mitigation}</dd>
                      </div>
                    )}
                  </dl>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground">{rule.threat_id}</span>
                    {rule.references.map((reference) => {
                      const url = referenceUrl(reference);
                      return url ? (
                        <a key={reference} href={url} target="_blank" rel="noreferrer" className={cn(badgeVariants({ variant: "outline" }), "underline")}>{reference}</a>
                      ) : (
                        <Badge key={reference} variant="outline">{reference}</Badge>
                      );
                    })}
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="link" size="sm" className="h-auto px-1">Why {rule.severity}?</Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[min(22rem,90vw)] text-xs leading-relaxed [--muted-foreground:var(--c-text-2)]">
                        <p className="m-0 mb-2">Likelihood {rule.likelihood} × impact {rule.impact} (OWASP Risk Rating).</p>
                        <p className="m-0 mb-2 text-muted-foreground [overflow-wrap:anywhere]">{rule.risk_rationale}</p>
                        <a href={rule.rating_source.url} target="_blank" rel="noreferrer" className="underline">Source: {rule.rating_source.id}</a>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <ul className="m-0 list-none p-0" aria-label={`Affected by ${rule.title}`}>
                      {visible.map((t) => <Place key={threatKey(t)} threat={t} mixed={mixed} {...actions} />)}
                    </ul>
                    {places.length > PLACES_SHOWN && (
                      <Button type="button" variant="outline" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
                        {all ? "Show fewer" : `Show all ${places.length}`}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </td>
          </tr>
        </CollapsibleContent>
      </tbody>
    </Collapsible>
  );
}
