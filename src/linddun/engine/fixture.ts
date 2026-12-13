import type { DfdGraph, GraphEdge, GraphNode } from "@/lib/dfd/schema";

// DFDs pequenos para os testes.
const provenance = { source: "code" as const, confidence: "high" as const, evidence: [{ note: "test" }] };

export const client: GraphNode = { id: "external_entity:client", kind: "external_entity", name: "User / Client", tags: ["client"], provenance };
export const process = (path: string, extra: Record<string, unknown> = {}): GraphNode => ({ id: `process:${path}`, kind: "process", name: path, path, provenance, extra });
export const api = (...routes: string[]): GraphNode =>
  process("api", { routes: routes.map((r, i) => ({ method: r.split(" ")[0], path: r.split(" ")[1], file: "api/main.py", line: i + 1 })) });
export const store = (technology: string, tags: string[] = []): GraphNode => ({ id: `data_store:${technology}`, kind: "data_store", name: technology, technology, tags, provenance });
export const thirdParty = (name: string, technology?: string): GraphNode => ({ id: `external_entity:${name}`, kind: "external_entity", name, technology, tags: ["third-party"], provenance });
export const edge = (source: GraphNode, target: GraphNode, label: string, rest: Partial<GraphEdge> = {}): GraphEdge => ({ id: `${source.id}->${target.id}:${label}`, source: source.id, target: target.id, label, provenance, ...rest });

export const graph = (nodes: GraphNode[], edges: GraphEdge[], extra?: Record<string, unknown>): DfdGraph => ({
  schema_version: "1", repository: { owner: "o", repo: "r" }, level: "detail", nodes, edges,
  meta: { producer: "backend-detail", generated_at: "2026-12-06T10:00:00Z" }, ...(extra ? { extra } : {}),
});

/** Utilizador -> api (com estas rotas) -> PostgreSQL */
export function webApp(...routes: string[]): DfdGraph {
  const a = api(...routes);
  const db = store("postgresql");
  return graph([client, a, db], [edge(client, a, "HTTP requests"), edge(a, db, "reads/writes")]);
}
