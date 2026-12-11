import type { ReactNode } from "react";
import type { DfdNodeKind } from "@/lib/api/types";
import { KIND_NAME, KindGlyph } from "@/components/dfd/kind-glyph";

const KINDS: DfdNodeKind[] = ["external", "process", "store"];

/**
 * A legenda por baixo do diagrama: o que quer dizer cada forma (retângulo, círculo, cilindro) e cada cor de contorno. A prévia do
 * dashboard e o canvas usam esta mesma, para os dois dizerem o mesmo.
 */
export function RiskKey({ children }: { children?: ReactNode }) {
  return (
    <ul className="dfd-risk-key" aria-label="Legend">
      {KINDS.map((kind) => (
        <li key={kind} className="dfd-kind-key"><KindGlyph kind={kind} size={15} />{KIND_NAME[kind]}</li>
      ))}
      <li className="dfd-key-divider" aria-hidden="true" />
      <li><i className="risk-high" />High</li>
      <li><i className="risk-medium" />Medium</li>
      <li><i className="risk-low" />Low</li>
      <li><i className="risk-none" />No findings</li>
      <li>Number shows the findings on each component</li>
      {children}
    </ul>
  );
}
