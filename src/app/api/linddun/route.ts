import { NextResponse } from "next/server";
import { isDfdGraph } from "@/lib/dfd/schema";
import { analyzeLinddun } from "@/linddun/engine";

/** O mesmo motor do navegador, como função serverless: recebe um DFD (docs/dfd-schema.md) e devolve o relatório. Não guarda nada. */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!isDfdGraph(body)) return NextResponse.json({ error: "The body must be a DFD graph (schema v1)." }, { status: 400 });
  return NextResponse.json(analyzeLinddun(body));
}
