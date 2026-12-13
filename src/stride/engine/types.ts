export const STRIDE_CATEGORIES = [
  "Spoofing",
  "Tampering",
  "Repudiation",
  "Information Disclosure",
  "Denial of Service",
  "Elevation of Privilege",
] as const;
export type StrideCategory = (typeof STRIDE_CATEGORIES)[number];

/** Severidade de uma ameaça: a matriz da OWASP Risk Rating Methodology (o "Note" conta como Low). */
export type Level = "Critical" | "High" | "Medium" | "Low";
/** Likelihood, impacto e confiança. */
export type Grade = "High" | "Medium" | "Low";
/** "confirmed": o DFD prova que o controlo falta. "unverified": o DFD não diz se o controlo existe. */
export type Verification = "confirmed" | "unverified";
export type TargetType = "process" | "data_store" | "data_flow" | "external_entity";
export type FindingType = "vulnerability" | "architectural_hardening";

/** Os valores publicados de onde saem a likelihood e o impacto de uma regra: a CAPEC do MITRE ou o OWASP API Security Top 10. */
export type RatingSource =
  | {
      kind: "capec";
      id: string; // "CAPEC-94"
      name: string;
      version: string; // "3.9"
      url: string;
      likelihood_of_attack: Grade;
      typical_severity: "Very High" | "High" | "Medium" | "Low" | "Very Low";
    }
  | {
      kind: "owasp-api-top10";
      id: string; // "API1:2023"
      name: string;
      version: string; // "2023"
      url: string;
      exploitability: "Easy" | "Average" | "Difficult";
      prevalence: "Widespread" | "Common" | "Difficult";
      detectability: "Easy" | "Average" | "Difficult";
      technical_impact: "Severe" | "Moderate" | "Minor";
    };

/** Uma regra do catálogo (catalog.json). */
export interface StrideRule {
  id: string; // "STRIDE-S-01"
  category: StrideCategory;
  stride_letter: string;
  applies_to: TargetType;
  finding_type?: FindingType;
  conditions?: Record<string, unknown>;
  title: string;
  description: string;
  mitigation?: string;
  references?: string[];
  rating_source: RatingSource;
}

/** O que, no repositório, sustenta uma ameaça. */
export interface StrideEvidence {
  detail: string;
  file?: string;
  line?: number;
}

/** Uma ameaça detetada: uma regra, num elemento ou ligação do DFD. */
export interface StrideThreat {
  threat_id: string;
  category: StrideCategory;
  stride_letter: string;
  /** Likelihood x impacto, pela matriz da OWASP. Numa ameaça "unverified" é a severidade potencial. */
  severity: Level;
  likelihood: Grade;
  impact: Grade;
  rating_source: RatingSource;
  risk_rationale: string;
  verification: Verification;
  target_type: TargetType;
  finding_type: FindingType;
  /** High quando "confirmed", Low quando "unverified". */
  confidence: Grade;
  component_id: string;
  component_name: string;
  /** Nós do DFD onde a ameaça se mostra: o elemento, ou a origem e o destino de uma ligação. */
  node_ids: string[];
  title: string;
  description: string;
  mitigation: string;
  references: string[];
  source: string | null;
  target: string | null;
  protocol: string | null;
  file_path: string | null;
  evidence: StrideEvidence[];
}

export interface StrideReport {
  repository: string; // "owner/repo"
  analyzed_at: string;
  catalog_version: string;
  /** "code": DFD com o código lido. "configuration": só ficheiros de configuração, vê menos. */
  scope: "code" | "configuration";
  summary: {
    total_findings: number;
    by_category: Record<StrideCategory, number>;
    by_severity: Record<Level, number>;
    by_type: Record<FindingType, number>;
    by_confidence: Record<Grade, number>;
    by_verification: Record<Verification, number>;
  };
  threats: StrideThreat[];
  /** Elemento do DFD -> categorias STRIDE que tem. */
  stride_matrix: Record<string, StrideCategory[]>;
  /** Nó do DFD -> o que o contém. Para mostrar a ameaça no que está à vista, quando o nó está fechado dentro de outro. */
  parents: Record<string, string>;
  /** Nó do DFD -> o seu nome, para as ligações se lerem sem os ids internos. */
  names?: Record<string, string>;
}
