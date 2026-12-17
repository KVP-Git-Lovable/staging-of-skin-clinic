// Pure helpers for cross-device sync: change detection, three-way merge and the offline outbox.
// Nothing here talks to the network, so it can be tested on its own.

/** JSON with sorted keys, so two copies with the same content always compare equal. */
export function stable(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.keys(val as Record<string, unknown>)
          .sort()
          .reduce<Record<string, unknown>>((o, k) => ((o[k] = (val as Record<string, unknown>)[k]), o), {})
      : val,
  );
}
export const same = (a: unknown, b: unknown) => stable(a ?? null) === stable(b ?? null);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export interface MergeResult<T> {
  /** Everything that could be combined without losing anyone's change. */
  merged: T;
  /** Fields (e.g. "intro" or "profile.name") that BOTH sides changed differently. */
  conflicts: string[];
}

/**
 * Combines "mine" and "theirs" against the copy both started from ("base").
 * A field only one side changed is taken from that side. A field both sides changed
 * differently is a conflict; the merged copy then holds THEIRS for it until a person chooses.
 * Plain objects are merged one level deeper (so two people can edit different profile fields).
 */
export function threeWay<T extends object>(base: T | null | undefined, mine: T, theirs: T, depth = 0, path = ""): MergeResult<T> {
  const out: Record<string, unknown> = {};
  const conflicts: string[] = [];
  const b = (base ?? {}) as Record<string, unknown>;
  const m = mine as Record<string, unknown>;
  const t = theirs as Record<string, unknown>;
  for (const k of new Set([...Object.keys(b), ...Object.keys(m), ...Object.keys(t)])) {
    const here = path ? `${path}.${k}` : k;
    const inBase = !!base && k in b;
    if (same(m[k], t[k])) out[k] = t[k];
    else if (inBase && same(m[k], b[k])) out[k] = t[k];
    else if (inBase && same(t[k], b[k])) out[k] = m[k];
    else if (k === "ideas" && isObj(m[k]) && isObj(t[k])) out[k] = unionLists(m[k] as Record<string, unknown>, t[k] as Record<string, unknown>);
    else if (depth < 1 && isObj(m[k]) && isObj(t[k]) && isObj(b[k] ?? {})) {
      const r = threeWay((b[k] as object) ?? {}, m[k] as object, t[k] as object, depth + 1, here);
      out[k] = r.merged;
      conflicts.push(...r.conflicts);
    } else {
      out[k] = t[k];
      conflicts.push(here);
    }
  }
  return { merged: out as T, conflicts };
}

function unionLists(a: Record<string, unknown>, b: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...b };
  for (const k of Object.keys(a)) {
    const x = Array.isArray(a[k]) ? (a[k] as unknown[]) : [];
    const y = Array.isArray(b[k]) ? (b[k] as unknown[]) : [];
    out[k] = [...y, ...x.filter((i) => !y.some((j) => same(i, j)))];
  }
  return out;
}

/** True when a failed request means "no connection" rather than "the database said no". */
export function isNetworkError(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false;
  if (e.code && e.code !== "") return false;
  return /failed to fetch|network|load failed|timeout|timed out|abort|offline|econn|could not be reached/i.test(e.message ?? "") || (typeof navigator !== "undefined" && navigator.onLine === false);
}

// ---- Offline outbox: every change not yet confirmed by the cloud is kept in this browser. ----
export interface Pending<T> {
  /** What this person has now. */
  mine: T;
  /** The cloud copy it was based on (null when it never reached the cloud). */
  base: T | null;
  /** Version of that cloud copy (needed for settings, which have no version inside them). */
  baseVersion?: number | null;
}
export interface Outbox {
  blogs: Record<string, Pending<unknown>>;
  settings: Pending<unknown> | null;
  occasions: Record<string, Pending<unknown>>;
  removedBlogs: string[];
  removedOccasions: string[];
}
export const OUTBOX_KEY = "blogAgent.outbox.v1";
export const CACHE_KEY = "blogAgent.cache.v1";
export const emptyOutbox = (): Outbox => ({ blogs: {}, settings: null, occasions: {}, removedBlogs: [], removedOccasions: [] });
export const outboxIsEmpty = (o: Outbox) =>
  !Object.keys(o.blogs).length && !o.settings && !Object.keys(o.occasions).length && !o.removedBlogs.length && !o.removedOccasions.length;

export function readOutbox(): Outbox {
  try {
    const raw = window.localStorage.getItem(OUTBOX_KEY);
    return raw ? { ...emptyOutbox(), ...(JSON.parse(raw) as Partial<Outbox>) } : emptyOutbox();
  } catch {
    return emptyOutbox();
  }
}
/** Returns false when the browser would not keep it (storage full or blocked). */
export function writeOutbox(o: Outbox): boolean {
  try {
    if (outboxIsEmpty(o)) window.localStorage.removeItem(OUTBOX_KEY);
    else window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(o));
    return true;
  } catch {
    return false;
  }
}
