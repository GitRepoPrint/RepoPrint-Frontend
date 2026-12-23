const SWEEP_MS= 60_000;
const hits= new Map<string, { times: number[]; until: number }>();
let sweptAt= 0;

function sweep(now: number) {
  if (now - sweptAt < SWEEP_MS) return;
  sweptAt= now;
  for (const [key, { until }] of hits) if (until <= now) hits.delete(key);
}

export function allow(key: string, limit: number, windowMs: number, now: number= Date.now()): boolean {
  sweep(now);
  const times= (hits.get(key)?.times ?? []).filter((time) => now - time < windowMs);
  const allowed= times.length < limit;
  if (allowed) times.push(now);
  hits.set(key, { times, until: (times.at(-1) ?? now) + windowMs });
  return allowed;
}

export const trackedKeys= () => hits.size;

export function resetRateLimits() {
  hits.clear();
  sweptAt= 0;
}
