import { useFalsePositives } from "@/hooks/use-false-positives";
import { listStrideFalsePositives as list, markStrideFalsePositive as mark, removeStrideFalsePositive as remove } from "@/stride/false-positives/api";

const api= { list, mark, remove };

export const useStrideFalsePositives= (repository: string, shared?: string) => useFalsePositives("STRIDE", api, repository, shared);
