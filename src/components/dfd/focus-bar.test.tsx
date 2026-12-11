// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { DfdFocus, FocusState } from "@/hooks/use-dfd-focus";
import { ALL_KINDS, applyFocus, listNodes } from "@/lib/dfd/focus";
import type { GraphView } from "@/lib/dfd/project";
import type { GraphNode } from "@/lib/dfd/schema";
import { FocusBar } from "./focus-bar";

const provenance = { source: "code" as const, confidence: "medium" as const, evidence: [{ note: "t" }] };
const nodes: GraphNode[] = Array.from({ length: 30 }, (_, i) => ({ id: `process:f${i}`, kind: "process", name: `folder-${i}`, path: `f${i}`, provenance }));
const view: GraphView = {
  nodes,
  edges: nodes.slice(0, -1).map((n, i) => ({ id: `e${i}`, source: n.id, target: nodes[i + 1].id, label: "imports", provenance })),
  children: {},
};

function focusIn(change: Partial<FocusState>): DfdFocus {
  const state: FocusState = { mode: "main", picked: [], kinds: new Set(ALL_KINDS), query: "", sort: "importance", levels: 2, includeAuxiliary: false, ...change };
  return {
    state,
    result: applyFocus(view, { mode: state.mode, picked: state.picked, kinds: state.kinds }),
    rows: listNodes(view, { kinds: state.kinds, query: state.query, sort: state.sort }),
    touched: false,
    setMode: vi.fn(), setLevels: vi.fn(), setIncludeAuxiliary: vi.fn(), togglePicked: vi.fn(), toggleKind: vi.fn(), setQuery: vi.fn(), setSort: vi.fn(), reset: vi.fn(),
  };
}

const show = (focus: DfdFocus) => render(<TooltipProvider><FocusBar focus={focus} /></TooltipProvider>);

beforeAll(() => {
  // O Radix mede o popover com ResizeObserver, que o jsdom não tem
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

describe("FocusBar", () => {
  it("starts on the main flow and says how much of the diagram that is", () => {
    show(focusIn({}));
    expect(screen.getByRole("status").textContent).toBe("10 of 30 components");
    expect(screen.getByRole("tab", { name: "Main flow" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("button", { name: /Choose components/ })).toBeNull();
  });

  it("counts every component in the whole diagram", () => {
    show(focusIn({ mode: "all" }));
    expect(screen.getByRole("status").textContent).toBe("30 components");
  });

  it("asks the hook for the view that was clicked", () => {
    const focus = focusIn({});
    show(focus);
    // Os separadores do Radix mudam no mousedown (como os do dashboard)
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Everything" }));
    expect(focus.setMode).toHaveBeenCalledWith("all");
  });

  it("keeps the filters behind a button, and counts the ones that were changed", () => {
    show(focusIn({}));
    expect(screen.queryByText("Folder depth")).toBeNull();
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
    cleanup();

    show(focusIn({ levels: 3, includeAuxiliary: true }));
    expect(screen.getByRole("button", { name: "Filters, 2 changed" })).toBeTruthy();
  });

  it("offers the types, the folder depth and the tests and docs option, with a reset only when something changed", () => {
    show(focusIn({}));
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    const panel = screen.getByRole("dialog");
    for (const text of ["Processes", "Data stores", "External entities", "Folder depth", "2 levels", "Tests, docs and examples"]) {
      expect(within(panel).getByText(text)).toBeTruthy();
    }
    expect(within(panel).queryByText("Reset filters")).toBeNull();
    cleanup();

    const focus = focusIn({ levels: 3 });
    show(focus);
    fireEvent.click(screen.getByRole("button", { name: "Filters, 1 changed" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(focus.reset).toHaveBeenCalled();
  });

  it("lists the components to choose from, with a checked box for each one chosen and no limit on how many", () => {
    const picked = nodes.slice(0, 14).map((n) => n.id);
    show(focusIn({ mode: "pick", picked }));
    fireEvent.click(screen.getByRole("button", { name: "Choose components, 14 chosen" }));
    const list = screen.getByRole("list", { name: "Components" });
    expect(within(list).getAllByRole("checkbox")).toHaveLength(30);
    expect(within(list).getAllByRole("checkbox").filter((box) => box.getAttribute("aria-checked") === "true")).toHaveLength(14);
    expect(screen.getByRole("status").textContent).toBe("14 of 30 components");
  });

  it("filters the list by what was typed", () => {
    show(focusIn({ mode: "pick", query: "folder-2" }));
    fireEvent.click(screen.getByRole("button", { name: /Choose components/ }));
    expect(within(screen.getByRole("list", { name: "Components" })).getAllByRole("checkbox")).toHaveLength(11); // folder-2 e folder-20 ... folder-29
    cleanup();

    show(focusIn({ mode: "pick", query: "zzz" }));
    fireEvent.click(screen.getByRole("button", { name: /Choose components/ }));
    expect(screen.getByText("No component matches.")).toBeTruthy();
  });

  it("keeps the list open after switching to Custom, even when the tab takes the focus", async () => {
    function Harness() {
      const [mode, setMode] = useState<FocusState["mode"]>("main");
      return <TooltipProvider><FocusBar focus={{ ...focusIn({ mode }), setMode }} /></TooltipProvider>;
    }
    render(<Harness />);
    const custom = screen.getByRole("tab", { name: "Custom" });
    fireEvent.mouseDown(custom);
    // O que o browser faz logo a seguir ao mousedown: o separador recebe o foco (antes, isto fechava a lista)
    await act(async () => {
      custom.focus();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole("list", { name: "Components" })).toBeTruthy();
  });
});
