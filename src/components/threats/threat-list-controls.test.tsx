// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useThreatSearch } from "./threat-list-controls";

type Item = { id: number; text: string };
const items: Item[] = Array.from({ length: 23 }, (_, i) => ({ id: i, text: i % 2 ? `Spoofing em api/login ${i}` : `Tampering na base de dados ${i}` }));
const text = (item: Item) => item.text;

describe("pesquisa e paginação das ameaças", () => {
  it("por omissão mostra 5 por página", () => {
    const { result } = renderHook(() => useThreatSearch(items, text));
    expect(result.current.pageCount).toBe(5);
    expect(result.current.visible).toHaveLength(5);
  });

  it("mostra 10 por página e navega entre páginas", () => {
    const { result } = renderHook(() => useThreatSearch(items, text, 10));
    expect(result.current.pageCount).toBe(3);
    expect(result.current.visible.map((i) => i.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    act(() => result.current.setPage(3));
    expect(result.current.visible.map((i) => i.id)).toEqual([20, 21, 22]);
    expect(result.current.start).toBe(20);
  });

  it("filtra por todos os termos, sem distinguir maiúsculas nem acentos, e volta à primeira página", () => {
    const { result } = renderHook(() => useThreatSearch(items, text));
    act(() => result.current.setPage(2));
    act(() => result.current.setQuery("SPOOFING lógin"));
    expect(result.current.page).toBe(1);
    expect(result.current.matches).toHaveLength(11);
    expect(result.current.matches.every((i) => i.text.startsWith("Spoofing"))).toBe(true);
    act(() => result.current.setQuery("spoofing dados"));
    expect(result.current.matches).toHaveLength(0);
    expect(result.current.pageCount).toBe(1);
  });

  it("não fica numa página que deixou de existir quando a lista encolhe", () => {
    const { result, rerender } = renderHook(({ list }) => useThreatSearch(list, text, 10), { initialProps: { list: items } });
    act(() => result.current.setPage(3));
    rerender({ list: items.slice(0, 15) });
    expect(result.current.page).toBe(2);
    expect(result.current.visible.map((i) => i.id)).toEqual([10, 11, 12, 13, 14]);
  });
});
