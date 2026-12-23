import { SEVERITY_LABEL } from "@/lib/findings";
import type { Effort } from "@/lib/api/types";

export const effortText = (effort: Effort) => `${SEVERITY_LABEL[effort.level]} · ${effort.estimate}`;
