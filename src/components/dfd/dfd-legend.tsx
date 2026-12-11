import { KIND_NAME, KindGlyph } from "@/components/dfd/kind-glyph";
import type { DfdNodeKind } from "@/lib/api/types";

const KINDS: DfdNodeKind[] = ["external", "process", "store"];
const RISKS = [
  { id: "high", label: "High risk", color: "var(--c-danger)" },
  { id: "medium", label: "Medium risk", color: "var(--c-warn)" },
  { id: "low", label: "Low risk", color: "var(--c-info)" },
  { id: "none", label: "No findings", color: "var(--c-border-strong)" },
] as const;

function Heading({ children }: { children: string }) {
  return <h3 className="m-0 mb-2 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{children}</h3>;
}

/**
 * Legenda do diagrama. Cada coisa tem um só significado: a forma diz o tipo do componente, a cor do contorno diz o risco e o
 * traço da linha diz se é um fluxo de dados ou uma dependência de código.
 */
export function DfdLegend() {
  return (
    <div className="flex flex-col gap-4 text-sm">
      <section>
        <Heading>Shape: component type</Heading>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {KINDS.map((kind) => (
            <li key={kind} className="flex items-center gap-2"><KindGlyph kind={kind} className="text-muted-foreground" />{KIND_NAME[kind]}</li>
          ))}
        </ul>
      </section>
      <section>
        <Heading>Outline: highest risk</Heading>
        <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-0">
          {RISKS.map((risk) => (
            <li key={risk.id} className="flex items-center gap-2">
              <span className="size-3 rounded-full border-2" style={{ borderColor: risk.color }} />
              {risk.label}
            </li>
          ))}
        </ul>
        <p className="m-0 mt-2 text-xs text-muted-foreground">The number on a component is how many findings it has.</p>
      </section>
      <section>
        <Heading>Lines</Heading>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          <li className="flex items-center gap-2"><svg width="24" height="8" aria-hidden="true"><path d="M0 4h24" stroke="currentColor" strokeWidth="2" className="text-muted-foreground" /></svg>Data flow</li>
          <li className="flex items-center gap-2"><svg width="24" height="8" aria-hidden="true"><path d="M0 4h24" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" className="text-muted-foreground" /></svg>Code dependency</li>
        </ul>
      </section>
    </div>
  );
}
