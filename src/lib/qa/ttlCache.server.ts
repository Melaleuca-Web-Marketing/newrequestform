/**
 * A small in-memory cache for reads from internal services: one load per key within the TTL, concurrent callers share one request, and a
 * failed load is not kept, so the next call tries again. A caller that needs the latest asks for a fresh read.
 */
export function createTtlCache(ttlMs: number) {
  const entries = new Map<string, { at: number; value: Promise<unknown> }>();
  return {
    clear: () => entries.clear(),
    get<T>(key: string, fresh: boolean, load: () => Promise<T>): Promise<T> {
      const hit = entries.get(key);
      if (hit && !fresh && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
      const value = load();
      entries.set(key, { at: Date.now(), value });
      value.catch(() => { if (entries.get(key)?.value === value) entries.delete(key); });
      return value;
    },
  };
}
