export const COLOR_VISION_MODES= ["off", "deuteranope", "protanope", "tritanope"] as const;
export type ColorVisionMode= (typeof COLOR_VISION_MODES)[number];
export type ColorTheme= "dark" | "light";
export type ColorVision= { mode: ColorVisionMode; strength: number };

export const MAX_STRENGTH= 10;
export const DEFAULT_COLOR_VISION: ColorVision= { mode: "off", strength: MAX_STRENGTH };

type Matrix= readonly (readonly [number, number, number])[];

type Correction= { matrix: Matrix; weakest: number };

const CORRECTIONS: Record<ColorTheme, Record<Exclude<ColorVisionMode, "off">, Correction>>= {
  dark: {
    deuteranope: { matrix: [[1.05, -0.04, -0.01], [0.14, 0.88, -0.02], [0.57, -0.9, 1.33]], weakest: 0 },
    protanope: { matrix: [[0.76, 0.21, 0.03], [-0.2, 1.17, 0.03], [-0.22, 0.05, 1.17]], weakest: 0 },
    tritanope: { matrix: [[0.76, 0.21, 0.03], [-0.26, 1.29, -0.03], [-0.22, 0.33, 0.89]], weakest: 0 },
  },
  light: {
    deuteranope: { matrix: [[0.67, 0.46, -0.13], [0.01, 0.93, 0.06], [0.51, -0.99, 1.48]], weakest: 0.6 },
    protanope: { matrix: [[1, -0.02, 0.02], [-0.01, 0.97, 0.04], [0.27, -0.44, 1.17]], weakest: 0.7 },
    tritanope: { matrix: [[0.97, -0.23, 0.26], [-0.01, 1.04, -0.03], [-0.09, 0.09, 1]], weakest: 0 },
  },
};

export function correctionMatrix({ mode, strength }: ColorVision, theme: ColorTheme): number[][] | null {
  if (mode === "off" || strength === 0) return null;
  const { matrix, weakest }= CORRECTIONS[theme][mode];
  const share= weakest + (1 - weakest) * (strength / MAX_STRENGTH);
  return matrix.map((row, i) => row.map((value, j) => (i === j ? 1 + share * (value - 1) : share * value)));
}

export function svgMatrixValues(matrix: number[][]): string {
  return [...matrix.map((row) => [...row, 0, 0]), [0, 0, 0, 1, 0]].flat().join(" ");
}

export function parseColorVision(raw: string | null): ColorVision {
  if (!raw) return DEFAULT_COLOR_VISION;
  try {
    const value= JSON.parse(raw) as Partial<ColorVision> | null;
    const mode= COLOR_VISION_MODES.find((known) => known === value?.mode);
    const strength= value?.strength;
    if (!mode || !Number.isInteger(strength) || strength! < 0 || strength! > MAX_STRENGTH) return DEFAULT_COLOR_VISION;
    return { mode, strength: strength! };
  } catch {
    return DEFAULT_COLOR_VISION;
  }
}
