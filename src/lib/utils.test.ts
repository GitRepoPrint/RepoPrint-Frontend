import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("cn", () => {
  it("joins class names and drops falsy ones", () => {
    expect(cn("a", false, undefined, null, "b", 0 && "c")).toBe("a b");
  });

  it("lets the later Tailwind utility win over a conflicting earlier one", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
    expect(cn("text-sm", { "text-lg": true })).toBe("text-lg");
  });
});

describe("shadcn theme mapping", () => {
  const css = read("src/styles/shadcn.css");

  it("is loaded by the global stylesheet, after Tailwind and before nothing else depends on it", () => {
    const globals = read("src/app/globals.css");
    expect(globals).toContain('@import "../styles/shadcn.css"');
    expect(globals.indexOf("@import 'tailwindcss'")).toBeLessThan(globals.indexOf("../styles/shadcn.css"));
  });

  it("reuses the app's own colors instead of defining a second palette", () => {
    const expected: Record<string, string> = {
      "--foreground": "var(--c-text)",
      "--card": "var(--c-surface)",
      "--popover": "var(--c-surface)",
      "--primary": "var(--c-accent)",
      "--secondary": "var(--c-surface-2)",
      "--muted": "var(--c-surface-2)",
      "--muted-foreground": "var(--c-text-3)",
      "--destructive": "var(--c-danger)",
      "--border": "var(--c-border)",
      "--input": "var(--c-border-strong)",
      "--ring": "var(--c-accent)",
    };
    for (const [token, value] of Object.entries(expected)) {
      expect(css, token).toContain(`${token}: ${value};`);
    }
  });

  it("gives both themes their own page background and primary text color", () => {
    expect(css).toMatch(/\.theme-dark\s*{[^}]*--background:\s*#0d1117;[^}]*--primary-foreground:/);
    expect(css).toMatch(/\.theme-light\s*{[^}]*--background:\s*#f6f7fb;[^}]*--primary-foreground:\s*#fff;/);
  });

  it("follows the app's theme classes for dark: variants, not a .dark class", () => {
    expect(css).toContain("@custom-variant dark (&:is(.theme-dark *));");
  });

  it("does not restyle every element in the app (no global border or outline rule)", () => {
    expect(css).not.toMatch(/(^|\n)\s*\*\s*{/);
    expect(css).not.toContain("@apply border-border");
  });
});
