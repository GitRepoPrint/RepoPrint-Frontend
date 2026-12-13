import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

import AppShell from "./app-shell";

const render = (pathname: string) => {
  path = pathname;
  return renderToStaticMarkup(<AppShell navbar={<nav />} footer={<footer />}>x</AppShell>);
};
const screen = (pathname: string) => render(pathname).match(/screen-(\w+)/)?.[1];

describe("AppShell screens", () => {
  it("treats the full diagram page as the full-screen canvas", () => {
    expect(screen("/repositories/o--r/dfd")).toBe("canvas");
  });

  it("treats the full diagram of a saved analysis the same way", () => {
    expect(screen("/repositories/o--r/history/0d3b6c1a-2b54-4c79-8a7e-3d1f4b5c6d7e/dfd")).toBe("canvas");
  });

  it("treats the dashboard, and the dashboard of a saved analysis, as the dashboard", () => {
    expect(screen("/repositories/o--r")).toBe("dashboard");
    expect(screen("/repositories/o--r/history")).toBe("dashboard");
    expect(screen("/repositories/o--r/history/0d3b6c1a-2b54-4c79-8a7e-3d1f4b5c6d7e")).toBe("dashboard");
  });

  it("leaves the other screens as they were", () => {
    expect(screen("/repositories")).toBe("repositories");
    expect(screen("/")).toBe("landing");
    expect(screen("/login")).toBe("login");
  });

  it("shows no footer on the canvas, saved or not", () => {
    expect(render("/repositories/o--r/history/x/dfd")).not.toContain("<footer");
    expect(render("/repositories/o--r")).toContain("<footer");
  });
});
