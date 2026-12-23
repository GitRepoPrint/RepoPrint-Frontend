import { falsePositivesApi } from "@/lib/api/false-positives";
import type { FalsePositive } from "@/lib/api/false-positives";
import type { LinddunThreat } from "@/linddun/engine/types";

export type LinddunFalsePositive= FalsePositive;

export const { list: listLinddunFalsePositives, mark: markLinddunFalsePositive, remove: removeLinddunFalsePositive }= falsePositivesApi<LinddunThreat>("linddun");
