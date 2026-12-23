import { falsePositivesApi } from "@/lib/api/false-positives";
import type { FalsePositive } from "@/lib/api/false-positives";
import type { StrideThreat } from "@/stride/engine/types";

export type StrideFalsePositive= FalsePositive;

/** Só o que o backend guarda: o texto da regra está no catálogo. */
function stored(t: StrideThreat) {
  const { threat_id, component_id, component_name, file_path, source, target, category, evidence } = t;
  return { threat_id, component_id, component_name, file_path, source, target, category, evidence };
}

export const { list: listStrideFalsePositives, mark: markStrideFalsePositive, remove: removeStrideFalsePositive }= falsePositivesApi("stride", stored);
