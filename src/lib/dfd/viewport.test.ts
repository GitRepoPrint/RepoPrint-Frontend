import { describe, expect, it } from "vitest";
import { NODE_HEIGHT, NODE_WIDTH } from "./graph";
import { READABLE_ZOOM, readableViewport } from "./viewport";

describe("readableViewport", () => {
  it("shows a small diagram whole and centred, never bigger than 100%", () => {
    const view = readableViewport([{ x: 0, y: 0 }, { x: 300, y: 0 }], 1200, 800);
    expect(view.zoom).toBe(1);
    const width = 300 + NODE_WIDTH;
    expect(view.x).toBe((1200 - width) / 2);
    expect(view.y).toBe(72 + (800 - 72 - 40 - NODE_HEIGHT) / 2); // centrado abaixo das barras do canto
  });

  it("does not shrink a big diagram below a readable zoom: it starts on the left instead", () => {
    const positions = Array.from({ length: 50 }, (_, i) => ({ x: (i % 10) * 260, y: Math.floor(i / 10) * 200 }));
    const view = readableViewport(positions, 1200, 700);
    expect(view.zoom).toBe(READABLE_ZOOM);
    expect(view.x).toBe(40); // o primeiro componente à esquerda, com margem
    expect(view.y).toBe(72); // não cabe na altura: começa por cima, abaixo das barras do canto
  });

  it("centres vertically when only the width does not fit", () => {
    const positions = Array.from({ length: 20 }, (_, i) => ({ x: i * 260, y: 0 }));
    const view = readableViewport(positions, 1200, 700);
    expect(view.zoom).toBe(READABLE_ZOOM);
    expect(view.x).toBe(40);
    expect(view.y).toBe(72 + (700 - 72 - 40 - NODE_HEIGHT * READABLE_ZOOM) / 2);
  });

  it("does nothing odd with an empty diagram", () => {
    expect(readableViewport([], 1200, 700)).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});

describe("readableViewport with a main component", () => {
  it("centres a big diagram on the main component instead of its corner", () => {
    const positions = Array.from({ length: 50 }, (_, i) => ({ x: (i % 10) * 260, y: Math.floor(i / 10) * 200 }));
    const focus = { x: 5 * 260, y: 2 * 200 };
    const view = readableViewport(positions, 1200, 700, focus);
    // o centro do componente fica no meio da área útil (abaixo das barras do canto)
    expect(focus.x + NODE_WIDTH / 2).toBeCloseTo((40 + (1200 - 80) / 2 - view.x) / view.zoom);
    expect(focus.y + NODE_HEIGHT / 2).toBeCloseTo((72 + (700 - 112) / 2 - view.y) / view.zoom);
  });

  it("ignores it when the whole diagram fits", () => {
    const positions = [{ x: 0, y: 0 }, { x: 300, y: 0 }];
    expect(readableViewport(positions, 1200, 800, { x: 300, y: 0 })).toEqual(readableViewport(positions, 1200, 800));
  });
});
