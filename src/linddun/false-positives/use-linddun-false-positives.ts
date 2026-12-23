import { useFalsePositives } from "@/hooks/use-false-positives";
import { listLinddunFalsePositives as list, markLinddunFalsePositive as mark, removeLinddunFalsePositive as remove } from "@/linddun/false-positives/api";

const api= { list, mark, remove };

export const useLinddunFalsePositives= (repository: string, shared?: string) => useFalsePositives("LINDDUN", api, repository, shared);
