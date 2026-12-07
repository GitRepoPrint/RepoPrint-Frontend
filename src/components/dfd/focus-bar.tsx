"use client";

import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { DetailLevel, DfdFocus } from "@/hooks/use-dfd-focus";
import { DEFAULT_LEVELS } from "@/hooks/use-dfd-focus";
import type { FocusMode, FocusSort } from "@/lib/dfd/focus";
import type { GraphNodeKind } from "@/lib/dfd/schema";

const MODES: { id: FocusMode; label: string }[] = [
  { id: "main", label: "Main flow" },
  { id: "pick", label: "Choose components" },
  { id: "all", label: "Whole diagram" },
];

const KINDS: { id: GraphNodeKind; label: string }[] = [
  { id: "process", label: "Processes" },
  { id: "data_store", label: "Data stores" },
  { id: "external_entity", label: "External" },
];

const SORTS: { id: FocusSort; label: string }[] = [
  { id: "importance", label: "Most connected" },
  { id: "name", label: "Name" },
  { id: "kind", label: "Type" },
];

const LEVELS: { id: DetailLevel; label: string }[] = [
  { id: 1, label: "1 level of folders" },
  { id: 2, label: "2 levels" },
  { id: 3, label: "3 levels" },
  { id: "all", label: "All levels" },
];

const KIND_LABEL: Record<GraphNodeKind, string> = { process: "Process", data_store: "Data store", external_entity: "External" };

function summary(focus: DfdFocus): string {
  const { shown, total } = focus.result;
  if (focus.state.mode === "all") return `Whole diagram: ${shown} components.`;
  if (focus.state.mode === "pick") return `${shown} of ${total} components chosen.`;
  return shown < total ? `Main data flow: ${shown} of ${total} components.` : `Showing all ${total} components: nothing to leave out.`;
}

const parseLevels = (value: string): DetailLevel => (value === "all" ? "all" : (Number(value) as 1 | 2 | 3));

/**
 * Controla o que se vê na vista completa do diagrama: o fluxo principal (sem limite de componentes), componentes escolhidos à
 * mão ou o diagrama inteiro; filtra por tipo, escolhe quantos níveis de pastas se veem e se entram testes e documentação.
 */
export function FocusBar({ focus, loading = false }: { focus: DfdFocus; loading?: boolean }) {
  const id = useId();
  const { state } = focus;
  const changed = state.mode !== "main" || state.kinds.size < KINDS.length || state.levels !== DEFAULT_LEVELS || state.includeAuxiliary;

  return (
    <section className="dfd-focus" aria-label="What the diagram shows">
      <div className="dfd-focus-row">
        <ToggleGroup
          type="single"
          className="dfd-focus-modes"
          aria-label="View"
          value={state.mode}
          onValueChange={(next) => { if (next) focus.setMode(next as FocusMode); }}
        >
          {MODES.map((mode) => (
            <ToggleGroupItem key={mode.id} value={mode.id} className="dfd-focus-mode">
              {mode.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ToggleGroup
          type="multiple"
          className="dfd-focus-kinds"
          aria-label="Types of component"
          value={KINDS.filter((kind) => state.kinds.has(kind.id)).map((kind) => kind.id)}
          onValueChange={(next) => {
            for (const kind of KINDS) if (next.includes(kind.id) !== state.kinds.has(kind.id)) focus.toggleKind(kind.id);
          }}
        >
          {KINDS.map((kind) => (
            <ToggleGroupItem key={kind.id} value={kind.id} className="dfd-focus-kind">
              {kind.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <label htmlFor={`${id}-levels`} className="dfd-focus-sort">
          <span>Detail</span>
          <Select value={String(state.levels)} onValueChange={(next) => focus.setLevels(parseLevels(next))}>
            <SelectTrigger id={`${id}-levels`}><SelectValue>{LEVELS.find((level) => level.id === state.levels)?.label}</SelectValue></SelectTrigger>
            <SelectContent>
              {LEVELS.map((level) => <SelectItem key={String(level.id)} value={String(level.id)}>{level.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <label className="dfd-focus-check">
          <Checkbox checked={state.includeAuxiliary} onCheckedChange={(next) => focus.setIncludeAuxiliary(next === true)} />
          <span>Include tests, docs and examples</span>
        </label>
        {changed && <button type="button" className="dfd-focus-reset" onClick={focus.reset}>Reset</button>}
      </div>

      {/* `loading`: o esqueleto da página usa esta mesma barra e só troca a frase, que ainda não se sabe */}
      <p className="dfd-focus-summary" role={loading ? undefined : "status"}>{loading ? <Skeleton inline width={260} height={14} /> : summary(focus)}</p>
      {state.mode === "main" && (
        <details className="dfd-focus-help">
          <summary>How is the main flow chosen?</summary>
          <p>
            It follows the data. Where requests come in (code that receives calls from the client) and where data ends up (databases
            and outside services, and the code that touches them) are the two ends; the main flow is every component on a path between
            them. Utilities, configuration and models that are not on any such path are left out, and so are tests, documentation,
            examples and scripts unless you include them.
          </p>
        </details>
      )}

      {state.mode === "pick" && (
        <div className="dfd-focus-picker">
          <div className="dfd-focus-picker-tools">
            <label htmlFor={`${id}-search`} className="sr-only">Search components</label>
            <input
              id={`${id}-search`}
              type="search"
              className="dfd-focus-search"
              placeholder="Search by name, folder or technology"
              value={state.query}
              onChange={(event) => focus.setQuery(event.target.value)}
            />
            <label htmlFor={`${id}-sort`} className="dfd-focus-sort">
              <span>Sort by</span>
              <Select value={state.sort} onValueChange={(next) => focus.setSort(next as FocusSort)}>
                <SelectTrigger id={`${id}-sort`}><SelectValue>{SORTS.find((sort) => sort.id === state.sort)?.label}</SelectValue></SelectTrigger>
                <SelectContent>
                  {SORTS.map((sort) => <SelectItem key={sort.id} value={sort.id}>{sort.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
          </div>
          <ul className="dfd-focus-list" aria-label="Components">
            {focus.rows.map((row) => (
              <li key={row.id}>
                <label>
                  <Checkbox checked={state.picked.includes(row.id)} onCheckedChange={() => focus.togglePicked(row.id)} />
                  <span className="dfd-focus-name">{row.name}</span>
                  <span className="dfd-focus-meta">{KIND_LABEL[row.kind]} · {row.connections} {row.connections === 1 ? "connection" : "connections"}</span>
                </label>
              </li>
            ))}
            {focus.rows.length === 0 && <li className="dfd-focus-none">No component matches.</li>}
          </ul>
        </div>
      )}
    </section>
  );
}
