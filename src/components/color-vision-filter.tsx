"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";
import { useColorVision } from "@/hooks/use-color-vision";
import { correctionMatrix, svgMatrixValues } from "@/lib/color-vision";

export function ColorVisionFilter() {
  const { colorVision }= useColorVision();
  const { resolvedTheme }= useTheme();
  const theme= resolvedTheme === "light" ? "light" : "dark";
  const matrix= correctionMatrix(colorVision, theme);
  const filterId= matrix ? `color-vision-${theme}-${colorVision.mode}-${colorVision.strength}` : null;

  useEffect(() => {
    const root= document.documentElement;
    root.toggleAttribute("data-color-vision", filterId !== null);
    root.style.setProperty("--color-vision", filterId ? `url(#${filterId})` : "none");
  }, [filterId]);

  if (!matrix || !filterId) return null;
  return (
    <svg className="color-vision-filter" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id={filterId} colorInterpolationFilters="linearRGB">
        <feColorMatrix type="matrix" values={svgMatrixValues(matrix)} />
      </filter>
    </svg>
  );
}
