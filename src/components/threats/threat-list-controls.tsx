"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";

export const THREATS_PER_PAGE = 5;

const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Se o texto tem todos os termos pesquisados, sem distinguir maiúsculas nem acentos. */
export function matchesQuery(text: string, query: string): boolean {
  const haystack = normalize(text);
  return normalize(query).split(/\s+/).filter(Boolean).every((term) => haystack.includes(term));
}

/**
 * Filtra uma lista de ameaças pelos termos pesquisados (todos têm de aparecer, sem distinguir
 * maiúsculas nem acentos) e devolve a página atual. A página volta ao início quando a pesquisa muda
 * e nunca fica para lá da última (por exemplo, depois de se marcar a última ameaça de uma página).
 * `text` deve ser estável (definida fora do componente), para a filtragem não se repetir a cada render.
 */
export function useThreatSearch<T>(items: readonly T[], text: (item: T) => string, perPage = THREATS_PER_PAGE) {
  const [query, setQueryState] = useState("");
  const [requestedPage, setPage] = useState(1);

  const matches = useMemo(() => {
    if (!query.trim()) return items;
    return items.filter((item) => matchesQuery(text(item), query));
  }, [items, query, text]);

  const pageCount = Math.max(1, Math.ceil(matches.length / perPage));
  const page = Math.min(requestedPage, pageCount);
  const start = (page - 1) * perPage;

  return {
    query,
    setQuery: (value: string) => { setQueryState(value); setPage(1); },
    matches,
    visible: matches.slice(start, start + perPage),
    page,
    pageCount,
    start,
    setPage,
  };
}

export function ThreatSearch({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className="threat-report-search">
      <Icon name="search" size={15} />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Search threats..." aria-label={label} />
      {value && (
        <button type="button" className="threat-report-search-clear" onClick={() => onChange("")} aria-label="Clear search">
          <Icon name="close" size={13} />
        </button>
      )}
    </label>
  );
}

type PagerProps = { page: number; pageCount: number; start: number; shown: number; total: number; onPage: (page: number) => void };

export function ThreatPager({ page, pageCount, start, shown, total, onPage }: PagerProps) {
  if (total === 0) return null;
  return (
    <nav className="threat-report-pager" aria-label="Pagination">
      <span>Showing {start + 1}–{start + shown} of {total}</span>
      {pageCount > 1 && (
        <div className="threat-report-pager-buttons">
          <button type="button" className="threat-report-action" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button type="button" className="threat-report-action" disabled={page === pageCount} onClick={() => onPage(page + 1)}>Next</button>
        </div>
      )}
    </nav>
  );
}
