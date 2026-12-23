import { describe, expect, it } from "vitest";
import { DEFAULT_COLOR_VISION, MAX_STRENGTH, correctionMatrix, parseColorVision, svgMatrixValues } from "./color-vision";
import type { ColorTheme, ColorVisionMode } from "./color-vision";

type Rgb= number[];
type Mode= Exclude<ColorVisionMode, "off">;

const SIMULATION: Record<Mode, number[][]>= {
  protanope: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranope: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanope: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const MODES= Object.keys(SIMULATION) as Mode[];
const STRENGTHS= Array.from({ length: MAX_STRENGTH + 1 }, (_, strength) => strength);

const SEVERITIES= {
  dark: ["#7fd8a8", "#f2b27a", "#ff8da1"],
  light: ["#177a4f", "#a85208", "#be123c"],
};
const TEXT_PAIRS= {
  dark: [["#7fd8a8", "#17332a"], ["#f2b27a", "#3a2a1c"], ["#ff8da1", "#3d1f29"], ["#8eb8eb", "#1d2d44"], ["#1b0a10", "#ff8da1"], ["#151023", "#a691ff"], ["#9ca4b6", "#171b24"], ["#fda4af", "#4c0519"], ["#fcd34d", "#451a03"], ["#d4d4d8", "#27272a"]],
  light: [["#177a4f", "#e1f4ea"], ["#a85208", "#fff0df"], ["#be123c", "#ffe8ed"], ["#2b5aa0", "#e6eefb"], ["#ffffff", "#be123c"], ["#b45309", "#fffbeb"], ["#ffffff", "#7259d6"], ["#5b6377", "#ffffff"], ["#be123c", "#fff1f2"], ["#52525b", "#f4f4f5"]],
};
const THEMES= ["dark", "light"] as const;
const CASES= THEMES.flatMap((theme) => MODES.map((mode) => [theme, mode] as const));

const linear= (hex: string): Rgb => [1, 3, 5].map((at) => {
  const value= parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
});
const apply= (matrix: number[][] | null, color: Rgb): Rgb =>
  matrix ? matrix.map((row) => Math.min(1, Math.max(0, row.reduce((sum, value, i) => sum + value * color[i], 0)))) : color;
const luminance= ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function contrast(a: Rgb, b: Rgb) {
  const [high, low]= [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

function lab([r, g, b]: Rgb) {
  const [x, y, z]= [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, luminance([r, g, b]), (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089]
    .map((value) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function weakestSeparation(theme: ColorTheme, mode: Mode, strength: number, colors= SEVERITIES[theme]) {
  const seen= colors.map((color) => lab(apply(SIMULATION[mode], apply(correctionMatrix({ mode, strength }, theme), linear(color)))));
  return Math.min(...seen.flatMap((a, i) => seen.slice(i + 1).map((b) => Math.hypot(...a.map((value, axis) => value - b[axis])))));
}

describe("correctionMatrix", () => {
  it("changes nothing when it is off or at strength 0", () => {
    expect(correctionMatrix(DEFAULT_COLOR_VISION, "dark")).toBeNull();
    expect(correctionMatrix({ mode: "protanope", strength: 0 }, "light")).toBeNull();
  });

  it.each(CASES)("keeps greys grey in the %s theme for a %s", (theme, mode) => {
    for (const strength of STRENGTHS.slice(1)) {
      for (const row of correctionMatrix({ mode, strength }, theme)!) expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1);
    }
  });

  it.each(CASES)("keeps the text readable (AA) at every strength in the %s theme for a %s", (theme, mode) => {
    for (const strength of STRENGTHS) {
      const matrix= correctionMatrix({ mode, strength }, theme);
      for (const [text, background] of TEXT_PAIRS[theme]) {
        expect(contrast(apply(matrix, linear(text)), apply(matrix, linear(background))), `${text} on ${background} at ${strength}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(CASES)("never brings the severity colors closer than the original in the %s theme for a %s", (theme, mode) => {
    const original= weakestSeparation(theme, mode, 0);
    for (const strength of STRENGTHS.slice(1)) expect(weakestSeparation(theme, mode, strength), `at ${strength}`).toBeGreaterThanOrEqual(original);
  });

  it.each(CASES)("sets the severity colors clearly apart at full strength in the %s theme for a %s", (theme, mode) => {
    expect(weakestSeparation(theme, mode, 0)).toBeLessThan(28);
    expect(weakestSeparation(theme, mode, MAX_STRENGTH)).toBeGreaterThan(38);
  });

  it.each(CASES)("keeps STRIDE and LINDDUN apart in the %s theme for a %s", (theme, mode) => {
    expect(weakestSeparation(theme, mode, MAX_STRENGTH, theme === "dark" ? ["#fb7185", "#a78bfa"] : ["#e11d48", "#7c3aed"])).toBeGreaterThan(30);
  });
});

describe("svgMatrixValues", () => {
  it("writes the 20 values of feColorMatrix and leaves transparency alone", () => {
    const values= svgMatrixValues(correctionMatrix({ mode: "tritanope", strength: 5 }, "dark")!).split(" ");

    expect(values).toHaveLength(20);
    expect(values.slice(15)).toEqual(["0", "0", "0", "1", "0"]);
  });
});

describe("parseColorVision", () => {
  it("reads a saved choice", () => {
    expect(parseColorVision('{"mode":"protanope","strength":4}')).toEqual({ mode: "protanope", strength: 4 });
  });

  it.each([null, "", "{", "null", "{}", '{"mode":"x","strength":4}', '{"mode":"protanope","strength":11}', '{"mode":"protanope","strength":"4"}'])("falls back to off for %s", (raw) => {
    expect(parseColorVision(raw)).toEqual(DEFAULT_COLOR_VISION);
  });
});
