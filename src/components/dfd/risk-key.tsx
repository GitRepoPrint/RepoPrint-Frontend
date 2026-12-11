import type { ReactNode } from "react";

/** A legenda do risco por baixo do diagrama. A prévia do dashboard e o canvas usam esta mesma, para os dois dizerem o mesmo. */
export function RiskKey({ children }: { children?: ReactNode }) {
  return (
    <ul className="dfd-risk-key" aria-label="Legend">
      <li><i className="risk-high" />High</li>
      <li><i className="risk-medium" />Medium</li>
      <li><i className="risk-low" />Low</li>
      <li><i className="risk-none" />No findings</li>
      <li>Number shows the findings on each component</li>
      {children}
    </ul>
  );
}
