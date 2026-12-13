"use client";

import { useMemo, useState } from "react";
import { useThreatSearch } from "@/components/threats/threat-list-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Finding, Framework, Severity } from "@/lib/api/types";
import { countBySeverity, SEVERITY_LABEL } from "@/lib/findings";
import { cn } from "@/lib/utils";

export const FINDINGS_PER_PAGE = 8;

type SeverityFilter = Severity | "all";
type FrameworkFilter = Framework | "all";

// estável (fora do componente), como o useThreatSearch pede
const searchText = (f: Finding) => [f.title, f.category, f.framework, f.file, f.ref].join(" ");

const filterItem =
  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 sm:px-3 data-[state=on]:bg-primary/15 data-[state=on]:text-primary";
const filterGroup = "inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-muted p-0.5";

/** Findings de um componente do DFD: filtros por severidade e framework, pesquisa, tabela e páginas. */
export function NodeFindings({ findings }: { findings: Finding[] }) {
  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [framework, setFramework] = useState<FrameworkFilter>("all");

  const severities = countBySeverity(findings);
  const frameworks = useMemo(() => [...new Set(findings.map((f) => f.framework))].sort(), [findings]);

  const filtered = useMemo(
    () =>
      findings.filter(
        (f) => (severity === "all" || f.severity === severity) && (framework === "all" || f.framework === framework),
      ),
    [findings, severity, framework],
  );
  const search = useThreatSearch(filtered, searchText, FINDINGS_PER_PAGE);

  // um ToggleGroup "single" deixa desmarcar tudo; aqui volta sempre a "All"
  const pickSeverity = (value: string) => { setSeverity((value || "all") as SeverityFilter); search.setPage(1); };
  const pickFramework = (value: string) => { setFramework((value || "all") as FrameworkFilter); search.setPage(1); };
  const clearFilters = () => { setSeverity("all"); setFramework("all"); search.setQuery(""); };

  return (
    <section className="col-span-full flex min-w-0 flex-col gap-3" aria-labelledby="dfd-node-findings-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 id="dfd-node-findings-title" className="m-0 text-base font-bold text-foreground">
          Findings <span className="font-mono text-sm font-semibold text-muted-foreground">{findings.length}</span>
        </h4>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" value={severity} onValueChange={pickSeverity} aria-label="Filter by severity" className={filterGroup}>
          <ToggleGroupItem value="all" className={filterItem}>All</ToggleGroupItem>
          {severities.map(({ severity: s, count }) => (
            <ToggleGroupItem key={s} value={s} className={filterItem}>
              {SEVERITY_LABEL[s]} <span className="font-mono text-[11px] opacity-70">{count}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {frameworks.length > 1 && (
          <ToggleGroup type="single" value={framework} onValueChange={pickFramework} aria-label="Filter by framework" className={filterGroup}>
            <ToggleGroupItem value="all" className={filterItem}>All</ToggleGroupItem>
            {frameworks.map((fw) => (
              <ToggleGroupItem key={fw} value={fw} className={filterItem}>{fw}</ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}

        <label className="relative ml-auto w-full min-w-0 sm:w-64">
          <Icon name="search" size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search.query}
            onChange={(event) => search.setQuery(event.target.value)}
            placeholder="Search findings..."
            aria-label="Search findings of this component"
            className="h-9 pl-9"
          />
        </label>
      </div>

      {search.matches.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          No findings match these filters.
          <Button type="button" variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[84px] sm:w-[96px]">Severity</TableHead>
                <TableHead>Finding</TableHead>
                <TableHead className="hidden w-[110px] md:table-cell">Framework</TableHead>
                <TableHead className="hidden w-[34%] lg:table-cell">File</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {search.visible.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="pr-0 align-top sm:pr-3">
                    {f.severity ? <Badge variant={f.severity}>{SEVERITY_LABEL[f.severity]}</Badge> : <Badge variant="outline">n/a</Badge>}
                  </TableCell>
                  <TableCell className="min-w-0 align-top">
                    <div className="font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">{f.title}</div>
                    <div className="mt-0.5 text-[13px] text-muted-foreground">
                      {f.category}
                      <span className="md:hidden"> · {f.framework}</span>
                    </div>
                    {f.file && <code data-slot="file" className={cn(fileClass, "mt-1.5 lg:hidden")}>{f.file}</code>}
                  </TableCell>
                  <TableCell className="hidden align-top md:table-cell">
                    <Badge variant="outline">{f.framework}</Badge>
                  </TableCell>
                  <TableCell className="hidden align-top lg:table-cell">
                    {f.file && <code data-slot="file" className={fileClass}>{f.file}</code>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {search.matches.length > 0 && (
        <nav className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground" aria-label="Findings pages">
          <span>
            Showing {search.start + 1}–{search.start + search.visible.length} of {search.matches.length}
            {search.matches.length < findings.length && ` (filtered from ${findings.length})`}
          </span>
          {search.pageCount > 1 && (
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={search.page === 1} onClick={() => search.setPage(search.page - 1)}>Previous</Button>
              <span className="font-mono text-xs">{search.page} / {search.pageCount}</span>
              <Button type="button" variant="outline" size="sm" disabled={search.page === search.pageCount} onClick={() => search.setPage(search.page + 1)}>Next</Button>
            </div>
          )}
        </nav>
      )}
    </section>
  );
}

const fileClass = "inline-block max-w-full truncate rounded-md border border-border bg-muted px-1.5 py-0.5 align-middle font-mono text-xs text-foreground";
