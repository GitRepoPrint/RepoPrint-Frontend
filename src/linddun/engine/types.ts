/** Uma carta LINDDUN GO, tal como está no baralho oficial (catalog.json). */
export interface LinddunCard {
  id: string; // "L1"
  category: LinddunCategory;
  title: string;
  hotspot: Hotspot;
  threat_sources: string[];
  description: string;
  elicitation_questions: string[];
  examples: string[];
  consequences: string[];
  additional_info: string;
}

export const LINDDUN_CATEGORIES = [
  "Linking",
  "Identifying",
  "Non-repudiation",
  "Detecting",
  "Data disclosure",
  "Unawareness and unintervenability",
  "Non-compliance",
] as const;
export type LinddunCategory = (typeof LINDDUN_CATEGORIES)[number];

/** Os hotspots que as cartas usam, com os nomes oficiais. */
export const HOTSPOTS = [
  "Inbound user",
  "Inbound user with personal data",
  "Inbound personal data",
  "Outbound user",
  "In/outbound user",
  "Outbound flows",
  "In/outbound flows",
  "Outbound personal data",
  "Processing",
  "Processing personal data",
  "Storage",
  "Storing",
  "Retrieving",
  "Storing/retrieving",
] as const;
export type Hotspot = (typeof HOTSPOTS)[number];

/** O que, no repositório, sustenta uma ameaça. */
export interface LinddunEvidence {
  detail: string;
  file?: string;
  line?: number;
}

/** Uma ameaça detetada: uma carta, num sítio do DFD, com provas. */
export interface LinddunThreat extends Omit<LinddunCard, "id"> {
  threat_id: string; // id da carta
  component_id: string; // id do nó ou da ligação do DFD
  component_name: string;
  /** Nós do DFD onde a ameaça se mostra. */
  node_ids: string[];
  source: string | null;
  target: string | null;
  file_path: string | null;
  evidence: LinddunEvidence[];
}

/** Uma carta cujo hotspot existe, mas a que só uma pessoa pode responder. */
export interface LinddunReview {
  card: LinddunCard;
  /** Pistas encontradas, que ajudam a responder mas não chegam para concluir. */
  hints: LinddunEvidence[];
  /** Nós do DFD de onde vêm as pistas: é onde o diagrama mostra a carta. Vazio quando não há pistas. */
  node_ids: string[];
}

export interface LinddunReport {
  repository: string; // "owner/repo"
  analyzed_at: string;
  catalog_version: string;
  /** "code": DFD com o código lido. "configuration": só ficheiros de configuração, vê menos. */
  scope: "code" | "configuration";
  /** to_review: só as cartas para rever com pistas no repositório (as que a interface e o PDF mostram). */
  summary: { total_findings: number; to_review: number; not_applicable: number; by_category: Record<LinddunCategory, number> };
  threats: LinddunThreat[];
  review: LinddunReview[];
  /** Cartas cujo hotspot não existe no DFD. */
  not_applicable: string[];
  /** Nó do DFD -> o que o contém. Para mostrar a ameaça no que está à vista, quando o nó está fechado dentro de outro. */
  parents: Record<string, string>;
}
