// Partilhado pelo canvas editável (canvas-view.tsx) e pelo diagrama guardado no histórico (history/saved-canvas.tsx),
// para os dois terem exatamente o mesmo aspeto.

export const FIT = { padding: 0.12, maxZoom: 1, duration: 200 } as const;

// Cores do fundo em pontos e do minimap, por tema (variáveis CSS que o React Flow lê).
export const THEME_VARS = [
  "[--xy-background-pattern-color:#363948]",
  "[.theme-light_&]:[--xy-background-pattern-color:#d0d4e4]",
  "[--xy-minimap-background-color:#1b1e29]",
  "[.theme-light_&]:[--xy-minimap-background-color:#ffffff]",
  "[--xy-attribution-background-color:transparent]",
  "[--xy-minimap-mask-background-color:#10141ccc]",
  "[.theme-light_&]:[--xy-minimap-mask-background-color:#f6f7fccc]",
].join(" ");
