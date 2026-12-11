"use client";

import { useId, useState } from "react";
import { KindGlyph } from "@/components/dfd/kind-glyph";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DetailLevel, DfdFocus } from "@/hooks/use-dfd-focus";
import { DEFAULT_LEVELS } from "@/hooks/use-dfd-focus";
import type { DfdNodeKind } from "@/lib/api/types";
import type { FocusMode, FocusSort } from "@/lib/dfd/focus";
import type { GraphNodeKind } from "@/lib/dfd/schema";

const MODES: { id: FocusMode; label: string; hint: string }[] = [
  {
    id: "main",
    label: "Main flow",
    hint: "Follows the data: every component on a path from where requests come in to where data ends up (databases and outside services). Utilities, configuration and models off those paths are left out.",
  },
  { id: "all", label: "Everything", hint: "Every component found in the repository." },
  { id: "pick", label: "Custom", hint: "Only the components you choose." },
];

const KINDS: { id: GraphNodeKind; label: string; glyph: DfdNodeKind }[] = [
  { id: "process", label: "Processes", glyph: "process" },
  { id: "data_store", label: "Data stores", glyph: "store" },
  { id: "external_entity", label: "External entities", glyph: "external" },
];

const SORTS: { id: FocusSort; label: string }[] = [
  { id: "importance", label: "Most connected" },
  { id: "name", label: "Name" },
  { id: "kind", label: "Type" },
];

const LEVELS: { id: DetailLevel; label: string }[] = [
  { id: 1, label: "1 level" },
  { id: 2, label: "2 levels" },
  { id: 3, label: "3 levels" },
  { id: "all", label: "All levels" },
];

const KIND_LABEL: Record<GraphNodeKind, string> = { process: "Process", data_store: "Data store", external_entity: "External" };

function summary(focus: DfdFocus): string {
  const { shown, total } = focus.result;
  if (focus.state.mode === "all") return `${shown} components`;
  return `${shown} of ${total} components`;
}

const parseLevels = (value: string): DetailLevel => (value === "all" ? "all" : (Number(value) as 1 | 2 | 3));

/** Quantos filtros estão fora do normal: é o número que aparece no botão "Filters". */
function activeFilters(focus: DfdFocus): number {
  const { state } = focus;
  return (state.kinds.size < KINDS.length ? 1 : 0) + (state.levels !== DEFAULT_LEVELS ? 1 : 0) + (state.includeAuxiliary ? 1 : 0);
}

/**
 * O que a vista completa do diagrama mostra, numa barra de separadores com o aspeto dos do dashboard (.dashboard-tab): o fluxo principal, tudo
 * ou à escolha. À direita, quanto do diagrama se está a ver e os filtros (tipos, níveis de pastas, testes e documentação), que se abrem
 * num popover para quem precisa deles; em "Custom", também a lista para escolher componentes.
 */
export function FocusBar({ focus, loading = false }: { focus: DfdFocus; loading?: boolean }) {
  const id = useId();
  const { state } = focus;
  const filters = activeFilters(focus);
  // Ao passar para "Custom" a lista abre-se logo: sem escolher nada, a vista fica vazia
  const [picking, setPicking] = useState(false);

  return (
    <section className="canvas-bar flex flex-wrap items-end gap-x-4 px-3" aria-label="What the diagram shows">
      <Tabs
        value={state.mode}
        onValueChange={(next) => {
          focus.setMode(next as FocusMode);
          if (next === "pick") setPicking(true);
        }}
        activationMode="manual"
      >
        <TabsList className="flex" aria-label="View">
          {/* A dica vai no title: um Tooltip à volta do separador trocava-lhe o data-state e o ativo deixava de se ver */}
          {MODES.map((mode) => <TabsTrigger key={mode.id} value={mode.id} className="dashboard-tab" title={mode.hint}>{mode.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      <div className="ml-auto flex flex-wrap items-center gap-2 self-center py-1.5">
        {/* `loading`: o esqueleto da página usa esta mesma barra e só troca a frase, que ainda não se sabe */}
        <span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums" role={loading ? undefined : "status"}>
          {loading ? <Skeleton inline width={110} height={12} /> : summary(focus)}
        </span>

        {state.mode === "pick" && (
          <Popover open={picking} onOpenChange={setPicking}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" aria-label={`Choose components, ${state.picked.length} chosen`}>
                Choose components
                <Badge variant="secondary" className="font-mono">{state.picked.length}</Badge>
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="flex w-[360px] flex-col gap-3 p-3"
              // Abre-se no mousedown do separador "Custom" e logo a seguir o separador recebe o foco: sem isto, o Radix tomava isso
              // por um clique fora e fechava a lista no mesmo instante. Ao mudar de separador o popover desaparece na mesma (sai do "Custom").
              onInteractOutside={(event) => {
                if ((event.target as Element | null)?.closest?.('[role="tablist"]')) event.preventDefault();
              }}
            >
              <div className="flex items-center gap-2">
                <label htmlFor={`${id}-search`} className="sr-only">Search components</label>
                <div className="relative flex-1">
                  <Icon name="search" size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id={`${id}-search`}
                    type="search"
                    className="h-8 w-full rounded-md border border-input bg-field pr-2 pl-8 text-sm text-field-foreground outline-none placeholder:text-placeholder focus:border-field-ring"
                    placeholder="Name, folder or technology"
                    value={state.query}
                    onChange={(event) => focus.setQuery(event.target.value)}
                  />
                </div>
                <Select value={state.sort} onValueChange={(next) => focus.setSort(next as FocusSort)}>
                  <SelectTrigger aria-label="Sort by" className="h-8! w-[140px]! text-xs!"><SelectValue>{SORTS.find((sort) => sort.id === state.sort)?.label}</SelectValue></SelectTrigger>
                  <SelectContent>
                    {SORTS.map((sort) => <SelectItem key={sort.id} value={sort.id}>{sort.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <ul className="m-0 -mx-1 flex max-h-72 list-none flex-col overflow-y-auto p-0" aria-label="Components">
                {focus.rows.map((row) => (
                  <li key={row.id}>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-1 py-1.5 hover:bg-accent">
                      <Checkbox checked={state.picked.includes(row.id)} onCheckedChange={() => focus.togglePicked(row.id)} />
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">{row.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{KIND_LABEL[row.kind]} · {row.connections}</span>
                    </label>
                  </li>
                ))}
                {focus.rows.length === 0 && <li className="px-1 py-4 text-center text-sm text-muted-foreground">No component matches.</li>}
              </ul>
            </PopoverContent>
          </Popover>
        )}

        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="sm" aria-label={filters ? `Filters, ${filters} changed` : "Filters"}>
              <Icon name="sliders" size={14} /> Filters
              {filters > 0 && <Badge className="font-mono">{filters}</Badge>}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-72 flex-col gap-4">
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 p-0 text-xs font-semibold text-muted-foreground">Show</legend>
              {KINDS.map((kind) => (
                <label key={kind.id} className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
                  <Checkbox checked={state.kinds.has(kind.id)} onCheckedChange={() => focus.toggleKind(kind.id)} />
                  <KindGlyph kind={kind.glyph} className="text-muted-foreground" />
                  {kind.label}
                </label>
              ))}
            </fieldset>
            <Separator />
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={`${id}-levels`} className="text-sm text-foreground">Folder depth</label>
              <Select value={String(state.levels)} onValueChange={(next) => focus.setLevels(parseLevels(next))}>
                <SelectTrigger id={`${id}-levels`} className="h-8! w-[120px]! text-xs!"><SelectValue>{LEVELS.find((level) => level.id === state.levels)?.label}</SelectValue></SelectTrigger>
                <SelectContent>
                  {LEVELS.map((level) => <SelectItem key={String(level.id)} value={String(level.id)}>{level.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={`${id}-aux`} className="text-sm text-foreground">Tests, docs and examples</label>
              <Switch id={`${id}-aux`} checked={state.includeAuxiliary} onCheckedChange={(next) => focus.setIncludeAuxiliary(next)} />
            </div>
            {filters > 0 && (
              <>
                <Separator />
                <Button type="button" variant="ghost" size="sm" className="-ml-3 self-start" onClick={focus.reset}>Reset filters</Button>
              </>
            )}
          </PopoverContent>
        </Popover>
      </div>
    </section>
  );
}
