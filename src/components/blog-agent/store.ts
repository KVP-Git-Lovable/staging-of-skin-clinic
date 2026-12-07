import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import {
  blogToRow, deleteBlogRow, deleteOccasionRows, fetchBlogRow, fetchOccasionRow, fetchSettingsRow, fetchShared, insertBlog, insertOccasions, insertSettings,
  occasionToRow, rowToBlog, rowToOccasion, updateBlogRow, updateOccasionRow, updateSettingsRow,
} from "./api";
import { isInlinePicture, saveBlogPicture } from "./picture-ai";
import { CACHE_KEY, emptyOutbox, isNetworkError, readOutbox, same, stable, threeWay, writeOutbox, type Outbox } from "./sync";
import { defaultOccasions, defaultSettings, existingWebsiteBlogs } from "./defaults";
import type { AgentSettings, AgentState, Blog, Occasion } from "./types";

// The agent saves to the shared database (one copy for every computer and every allowed person).
// Every change is also kept in this browser until the cloud has confirmed it, so a lost connection
// loses nothing; when the connection returns the changes are merged safely (see sync.ts).
// Only when the shared tables are missing, or you have no permission, does it fall back to saving
// in this browser alone (localStorage, "local" mode). Nothing is sent to the website either way.
const KEY = "blogAgent.v1";
export type SavePhase = "saved" | "saving" | "unsaved" | "offline" | "error" | "conflict";
/** A change two people made to the same thing. A person chooses which to keep. */
export interface Conflict {
  key: string;
  kind: "blog" | "settings" | "occasion";
  id: string;
  title: string;
  /** Which fields both people changed differently. */
  fields: string[];
  mine: Record<string, unknown>;
  /** The other person's copy, or null when they deleted it. */
  theirs: Record<string, unknown> | null;
  theirsVersion: number;
  /** Everything that could be combined (holds THEIR value where both changed). */
  merged: Record<string, unknown> | null;
}
export type ConflictChoice = "mine" | "theirs" | "copy";
export type StorageMode = "loading" | "shared" | "local" | "error";
/** Why the agent is saving in this browser only, or why it could not load. */
export type LocalReason = "not-set-up" | "no-permission" | "network";

function initial(): AgentState {
  return { blogs: [], occasions: defaultOccasions(), settings: defaultSettings() };
}

function mergeSettings(saved?: Partial<AgentSettings> | null): AgentSettings {
  const base = defaultSettings();
  if (!saved) return base;
  const pictures = saved.pictures === "web" ? "both" : saved.pictures;
  return { ...base, ...saved, ...(pictures ? { pictures } : {}), links: { ...base.links, ...(saved.links ?? {}) }, types: saved.types?.length ? saved.types : base.types };
}

function readLocalRaw(): Partial<AgentState> | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Partial<AgentState>) : null;
  } catch {
    return null;
  }
}

function load(): AgentState {
  const saved = readLocalRaw();
  if (!saved) return initial();
  const base = initial();
  const settings = mergeSettings(saved.settings);
  return {
    blogs: [...existingWebsiteBlogs(settings.profile), ...(saved.blogs ?? []).filter((b) => !b.existing)],
    occasions: saved.occasions?.length ? saved.occasions : base.occasions,
    settings,
  };
}

const localDraftsOf = () => (readLocalRaw()?.blogs ?? []).filter((b) => !b.existing);

/** Tells "the tables are not set up" from "no permission" from a temporary network problem. */
export function reasonOf(error: { code?: string; message?: string }): LocalReason {
  const msg = (error.message ?? "").toLowerCase();
  if (["42P01", "PGRST205", "PGRST200"].includes(error.code ?? "") || msg.includes("does not exist") || msg.includes("schema cache")) return "not-set-up";
  if (error.code === "42501" || msg.includes("permission denied") || msg.includes("row-level security")) return "no-permission";
  return "network";
}


type Cloud = { blogs: Map<string, Blog>; occasions: Map<string, Occasion>; settings: AgentSettings | null; settingsVersion: number | null };
const nov = <T extends { version?: number }>(o: T): T => {
  const c = { ...o };
  delete c.version;
  return c;
};
const blogKey = (b: Blog) => stable(blogToRow(b));
const occKey = (o: Occasion) => stable(occasionToRow(o));
const setKey = (s: AgentSettings) => stable(s);
const getPath = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), o);
function setPath(o: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split(".");
  let cur = o;
  keys.slice(0, -1).forEach((k) => {
    cur[k] = { ...((cur[k] as Record<string, unknown>) ?? {}) };
    cur = cur[k] as Record<string, unknown>;
  });
  cur[keys[keys.length - 1]] = value;
}

export function useBlogAgentState() {
  const [state, setState] = useState<AgentState>(load);
  const [mode, setMode] = useState<StorageMode>("loading");
  const [reason, setReason] = useState<LocalReason | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [localDrafts, setLocalDrafts] = useState<number>(() => localDraftsOf().length);
  const [phase, setPhase] = useState<"idle" | "saving" | "error">("idle");
  const [offline, setOffline] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState("");
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [rev, setRev] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const modeRef = useRef<StorageMode>("loading");
  modeRef.current = mode;
  const conflictsRef = useRef<Conflict[]>([]);
  conflictsRef.current = conflicts;
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const cloud = useRef<Cloud>({ blogs: new Map(), occasions: new Map(), settings: null, settingsVersion: null });
  const removedBlogs = useRef<Set<string>>(new Set());
  const removedOcc = useRef<Set<string>>(new Set());
  const legacyIds = useRef<Set<string>>(new Set());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const flushQueued = useRef(false);
  const retryN = useRef(0);
  const run = useRef({ net: false, error: "" });
  const migrated = useRef(false);
  const bump = () => setRev((n) => n + 1);

  const exclusive = <T,>(fn: () => Promise<T>): Promise<T> => {
    const p = queue.current.then(fn, fn);
    queue.current = p.catch(() => undefined);
    return p;
  };
  const hasConflict = (kind: Conflict["kind"], id: string) => conflictsRef.current.some((c) => c.key === `${kind}:${id}`);
  const addConflict = (c: Conflict) => {
    conflictsRef.current = [...conflictsRef.current.filter((x) => x.key !== c.key), c];
    setConflicts(conflictsRef.current);
  };

  // ---- what is waiting to be saved ----
  const isBlogDirty = (b: Blog) => {
    const c = cloud.current.blogs.get(b.id);
    return !c || blogKey(b) !== blogKey(c);
  };
  const isOccDirty = (o: Occasion) => {
    const c = cloud.current.occasions.get(o.id);
    return !c || occKey(o) !== occKey(c);
  };
  const isSettingsDirty = (s: AgentSettings) => {
    const c = cloud.current.settings;
    return c ? setKey(s) !== setKey(c) : !same(s, defaultSettings());
  };
  const pending =
    mode === "shared"
      ? state.blogs.filter((b) => !b.existing && isBlogDirty(b)).length +
        (isSettingsDirty(state.settings) ? 1 : 0) +
        state.occasions.filter(isOccDirty).length +
        removedBlogs.current.size +
        removedOcc.current.size
      : 0;
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  rev;

  // ---- keep a copy of everything not yet confirmed (survives closing the tab or going offline) ----
  useEffect(() => {
    if (mode !== "shared") return;
    const ob: Outbox = emptyOutbox();
    for (const b of state.blogs) if (!b.existing && isBlogDirty(b)) ob.blogs[b.id] = { mine: b, base: cloud.current.blogs.get(b.id) ?? null };
    if (isSettingsDirty(state.settings)) ob.settings = { mine: state.settings, base: cloud.current.settings, baseVersion: cloud.current.settingsVersion };
    for (const o of state.occasions) if (isOccDirty(o)) ob.occasions[o.id] = { mine: o, base: cloud.current.occasions.get(o.id) ?? null };
    ob.removedBlogs = [...removedBlogs.current];
    ob.removedOccasions = [...removedOcc.current];
    if (!writeOutbox(ob)) setSyncError("This browser could not keep a safety copy of your unsaved changes.");
  }, [state, rev, mode]);

  useEffect(() => {
    if (mode !== "shared" || pending === 0) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [mode, pending]);

  const writeCache = () => {
    try {
      window.localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ blogs: [...cloud.current.blogs.values()], occasions: [...cloud.current.occasions.values()], settings: cloud.current.settings, settingsVersion: cloud.current.settingsVersion }),
      );
    } catch {
      /* the cache is only a convenience for opening while offline */
    }
  };

  // ---- two people changed the same thing ----
  function reconcile<T extends object>(
    kind: Conflict["kind"],
    id: string,
    title: string,
    base: T | null,
    mine: T,
    theirs: T,
    version: number,
    keyOf: (v: T) => string,
    io: { cloudSet: (v: T, ver: number) => void; stateSet: (v: T, ver: number) => void },
  ) {
    io.cloudSet(theirs, version);
    if (keyOf(mine) === keyOf(theirs)) return io.stateSet(mine, version);
    const r = threeWay<T>(base, mine, theirs);
    if (!r.conflicts.length) return io.stateSet(r.merged, version);
    addConflict({
      key: `${kind}:${id}`, kind, id, title, fields: r.conflicts, theirsVersion: version,
      mine: mine as Record<string, unknown>, theirs: theirs as Record<string, unknown>, merged: r.merged as Record<string, unknown>,
    });
  }
  const blogIo = (id: string) => ({
    cloudSet: (v: Blog, ver: number) => cloud.current.blogs.set(id, { ...v, version: ver }),
    stateSet: (v: Blog, ver: number) => setState((s) => ({ ...s, blogs: s.blogs.map((b) => (b.id === id ? { ...v, version: ver } : b)) })),
  });
  const occIo = (id: string) => ({
    cloudSet: (v: Occasion, ver: number) => cloud.current.occasions.set(id, { ...v, version: ver }),
    stateSet: (v: Occasion, ver: number) => setState((s) => ({ ...s, occasions: s.occasions.map((o) => (o.id === id ? { ...v, version: ver } : o)) })),
  });
  const settingsIo = {
    cloudSet: (v: AgentSettings, ver: number) => {
      cloud.current.settings = v;
      cloud.current.settingsVersion = ver;
    },
    stateSet: (v: AgentSettings) => setState((s) => ({ ...s, settings: v })),
  };
  const reconcileBlog = (base: Blog | null, mine: Blog, theirs: Blog) =>
    reconcile("blog", mine.id, mine.title || "Untitled blog", base && nov(base), nov(mine), nov(theirs), theirs.version ?? 1, blogKey, blogIo(mine.id));
  const reconcileOcc = (base: Occasion | null, mine: Occasion, theirs: Occasion) =>
    reconcile("occasion", mine.id, mine.name, base && nov(base), nov(mine), nov(theirs), theirs.version ?? 1, occKey, occIo(mine.id));
  const reconcileSettings = (base: AgentSettings | null, mine: AgentSettings, theirs: AgentSettings, version: number) =>
    reconcile("settings", "settings", "Settings and business profile", base, mine, theirs, version, setKey, settingsIo);
  const deletedElsewhere = (kind: "blog" | "occasion", id: string, title: string, mine: Record<string, unknown>) =>
    addConflict({ key: `${kind}:${id}`, kind, id, title, fields: [], mine, theirs: null, theirsVersion: 0, merged: null });

  // ---- save everything that is waiting ----
  const flushOnce = async () => {
    if (modeRef.current !== "shared") return;
    const r: { net: boolean; error: string } = { net: false, error: "" };
    run.current = r;
    const fail = (e?: { code?: string; message?: string }) => {
      if (isNetworkError(e)) r.net = true;
      else r.error = e?.message || "The shared database did not accept the change.";
    };
    const st = stateRef.current;
    const blogs = st.blogs.filter((b) => !b.existing && !hasConflict("blog", b.id) && isBlogDirty(b));
    const settingsDirty = !hasConflict("settings", "settings") && isSettingsDirty(st.settings);
    const occs = st.occasions.filter((o) => !hasConflict("occasion", o.id) && isOccDirty(o));
    if (!blogs.length && !settingsDirty && !occs.length && !removedBlogs.current.size && !removedOcc.current.size) return;
    setPhase("saving");
    let needPull = false;
    try {
      for (const b of blogs) {
        if (r.net) break;
        const c = cloud.current.blogs.get(b.id);
        const res = c ? await updateBlogRow(b, c.version ?? 1) : await insertBlog(b);
        if (res.error) {
          fail(res.error);
          continue;
        }
        if (res.row) {
          cloud.current.blogs.set(b.id, { ...b, version: Number(res.row.version ?? 1) });
          setState((s) => ({ ...s, blogs: s.blogs.map((x) => (x.id === b.id ? { ...x, version: Number(res.row?.version ?? 1) } : x)) }));
          if (legacyIds.current.delete(b.id)) dropLegacyDraft(b.id);
          continue;
        }
        // Someone else saved first (conflict), or the id already exists (a copy from another computer).
        const got = await fetchBlogRow(b.id);
        if (got.error) {
          fail(got.error);
          continue;
        }
        if (!got.blog) {
          if (c) deletedElsewhere("blog", b.id, b.title || "Untitled blog", nov(b) as unknown as Record<string, unknown>);
          else cloud.current.blogs.delete(b.id);
        } else if (c && got.blog.version === c.version) {
          r.error = "You may not have permission to change this blog.";
        } else {
          reconcileBlog(c ?? null, b, got.blog);
          needPull = true;
        }
      }
      if (settingsDirty && !r.net) {
        const mine = stateRef.current.settings;
        const had = cloud.current.settingsVersion;
        const res = had === null ? await insertSettings(mine) : await updateSettingsRow(mine, had);
        if (res.error) fail(res.error);
        else if (res.row) {
          cloud.current.settings = mine;
          cloud.current.settingsVersion = Number(res.row.version ?? 1);
        } else {
          const got = await fetchSettingsRow();
          if (got.error) fail(got.error);
          else if (!got.value || got.version === undefined) cloud.current.settingsVersion = null;
          else if (got.version === had) r.error = "You may not have permission to change the settings.";
          else {
            reconcileSettings(cloud.current.settings, mine, mergeSettings(got.value), got.version);
            needPull = true;
          }
        }
      }
      const fresh = occs.filter((o) => !cloud.current.occasions.has(o.id));
      if (fresh.length && !r.net) {
        const res = await insertOccasions(fresh);
        if (res.error) fail(res.error);
        else {
          res.saved.forEach((id) => cloud.current.occasions.set(id, { ...(fresh.find((o) => o.id === id) as Occasion), version: 1 }));
          if (res.saved.length < fresh.length) needPull = true;
        }
      }
      for (const o of occs.filter((x) => cloud.current.occasions.has(x.id))) {
        if (r.net) break;
        const c = cloud.current.occasions.get(o.id) as Occasion;
        const res = await updateOccasionRow(o, c.version ?? 1);
        if (res.error) fail(res.error);
        else if (res.row) cloud.current.occasions.set(o.id, { ...o, version: Number(res.row.version ?? 1) });
        else {
          const got = await fetchOccasionRow(o.id);
          if (got.error) fail(got.error);
          else if (!got.occasion) deletedElsewhere("occasion", o.id, o.name, nov(o) as unknown as Record<string, unknown>);
          else if (got.occasion.version === c.version) r.error = "You may not have permission to change the calendar.";
          else reconcileOcc(c, o, got.occasion);
        }
      }
      for (const id of [...removedBlogs.current]) {
        if (r.net) break;
        const res = (await deleteBlogRow(id)) as { error?: { code?: string; message?: string } };
        if (res?.error) fail(res.error);
        else {
          removedBlogs.current.delete(id);
          cloud.current.blogs.delete(id);
        }
      }
      if (removedOcc.current.size && !r.net) {
        const ids = [...removedOcc.current];
        const res = (await deleteOccasionRows(ids)) as { error?: { code?: string; message?: string } };
        if (res?.error) fail(res.error);
        else
          ids.forEach((id) => {
            removedOcc.current.delete(id);
            cloud.current.occasions.delete(id);
          });
      }
    } catch (e) {
      fail({ message: e instanceof Error ? e.message : String(e) });
    }
    bump();
    if (r.net) {
      setOffline(true);
      setPhase("idle");
      window.clearTimeout(timers.current.retry);
      timers.current.retry = setTimeout(() => void tick(), Math.min(30000, 4000 * 2 ** retryN.current++));
    } else {
      setOffline(false);
      retryN.current = 0;
      setSyncError(r.error);
      setPhase(r.error ? "error" : "idle");
      if (!r.error) setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      writeCache();
      if (needPull) void exclusive(pullOnce);
    }
  };
  const flush = (): Promise<unknown> => {
    if (flushQueued.current) return queue.current;
    flushQueued.current = true;
    return exclusive(async () => {
      flushQueued.current = false;
      await flushOnce();
    });
  };
  const scheduleFlush = (ms = 800) => {
    window.clearTimeout(timers.current.flush);
    timers.current.flush = setTimeout(() => void flush(), ms);
    bump();
  };

  // ---- bring in what other computers saved ----
  const pullOnce = async () => {
    if (modeRef.current !== "shared") return;
    let data;
    try {
      const got = await fetchShared();
      if (got.error) {
        if (isNetworkError(got.error)) setOffline(true);
        return;
      }
      data = got.data;
    } catch {
      setOffline(true);
      return;
    }
    if (!data) return;
    setOffline(false);
    const st = stateRef.current;
    const c = cloud.current;
    // blogs
    const theirIds = new Set(data.blogs.map((b) => b.id));
    const adds: Blog[] = [];
    for (const t of data.blogs) {
      const mine = st.blogs.find((b) => b.id === t.id);
      const known = c.blogs.get(t.id);
      if (!mine) {
        if (!removedBlogs.current.has(t.id)) {
          adds.push(t);
          c.blogs.set(t.id, t);
        }
      } else if (hasConflict("blog", t.id)) {
        continue;
      } else if (!known) {
        reconcileBlog(null, mine, t);
      } else if (known.version !== t.version) {
        if (blogKey(mine) === blogKey(known)) {
          c.blogs.set(t.id, t);
          setState((s) => ({ ...s, blogs: s.blogs.map((b) => (b.id === t.id ? t : b)) }));
        } else reconcileBlog(known, mine, t);
      }
    }
    const gone: string[] = [];
    for (const b of st.blogs) {
      if (b.existing || theirIds.has(b.id) || !c.blogs.has(b.id) || removedBlogs.current.has(b.id)) continue;
      if (isBlogDirty(b)) deletedElsewhere("blog", b.id, b.title || "Untitled blog", nov(b) as unknown as Record<string, unknown>);
      else {
        gone.push(b.id);
        c.blogs.delete(b.id);
      }
    }
    // settings (this holds the business profile)
    if (data.settings && data.settingsVersion !== null && data.settingsVersion !== c.settingsVersion) {
      const theirs = mergeSettings(data.settings);
      if (!c.settings || setKey(st.settings) === setKey(c.settings)) {
        c.settings = theirs;
        c.settingsVersion = data.settingsVersion;
        setState((s) => ({ ...s, settings: theirs, blogs: [...existingWebsiteBlogs(theirs.profile), ...s.blogs.filter((b) => !b.existing)] }));
      } else if (!hasConflict("settings", "settings")) reconcileSettings(c.settings, st.settings, theirs, data.settingsVersion);
    }
    // calendar
    const theirOcc = new Set(data.occasions.map((o) => o.id));
    const occAdds: Occasion[] = [];
    for (const t of data.occasions) {
      const mine = st.occasions.find((o) => o.id === t.id);
      const known = c.occasions.get(t.id);
      if (!mine) {
        if (!removedOcc.current.has(t.id)) {
          occAdds.push(t);
          c.occasions.set(t.id, t);
        }
      } else if (hasConflict("occasion", t.id)) continue;
      else if (!known) reconcileOcc(null, mine, t);
      else if (known.version !== t.version) {
        if (occKey(mine) === occKey(known)) {
          c.occasions.set(t.id, t);
          setState((s) => ({ ...s, occasions: s.occasions.map((o) => (o.id === t.id ? t : o)) }));
        } else reconcileOcc(known, mine, t);
      }
    }
    const occGone: string[] = [];
    for (const o of st.occasions) {
      if (theirOcc.has(o.id) || !c.occasions.has(o.id) || removedOcc.current.has(o.id)) continue;
      if (isOccDirty(o)) deletedElsewhere("occasion", o.id, o.name, nov(o) as unknown as Record<string, unknown>);
      else {
        occGone.push(o.id);
        c.occasions.delete(o.id);
      }
    }
    if (adds.length || gone.length || occAdds.length || occGone.length) {
      setState((s) => ({
        ...s,
        blogs: [...s.blogs.filter((b) => !gone.includes(b.id)), ...adds.filter((a) => !s.blogs.some((b) => b.id === a.id))],
        occasions: [...s.occasions.filter((o) => !occGone.includes(o.id)), ...occAdds.filter((a) => !s.occasions.some((o) => o.id === a.id))],
      }));
    }
    if (gone.length) toast({ title: `${gone.length} blog${gone.length > 1 ? "s were" : " was"} deleted by someone else`, description: "It is removed from this screen." });
    writeCache();
    bump();
  };
  const tick = async () => {
    await flush();
    if (!run.current.net) await exclusive(pullOnce);
    if (pendingNow() && !run.current.net && !run.current.error) scheduleFlush(300);
  };
  const pendingNow = () =>
    stateRef.current.blogs.some((b) => !b.existing && !hasConflict("blog", b.id) && isBlogDirty(b)) ||
    (!hasConflict("settings", "settings") && isSettingsDirty(stateRef.current.settings));

  // ---- first load ----
  useEffect(() => {
    let cancelled = false;
    setMode("loading");
    (async () => {
      let last: { code?: string; message?: string } = { message: "The shared database could not be reached." };
      for (let i = 0; i < 3; i++) {
        try {
          const { data, error } = await fetchShared();
          if (cancelled) return;
          if (!error && data) {
            startFrom(data, false);
            return;
          }
          last = error ?? last;
          const why = reasonOf(last);
          if (why !== "network") {
            setReason(why);
            setMode("local");
            return;
          }
        } catch (e) {
          last = { message: e instanceof Error ? e.message : String(e) };
        }
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
        if (cancelled) return;
      }
      if (cancelled) return;
      // No connection: open the last copy this browser saw, so work can continue and be merged later.
      try {
        const raw = window.localStorage.getItem(CACHE_KEY);
        const cached = raw ? JSON.parse(raw) : null;
        if (cached) {
          startFrom(
            {
              blogs: (cached.blogs ?? []) as Blog[],
              occasions: (cached.occasions ?? []) as Occasion[],
              settings: cached.settings ?? null,
              settingsVersion: cached.settingsVersion ?? null,
            },
            true,
          );
          return;
        }
      } catch {
        /* no usable copy */
      }
      setReason("network");
      setMode("error");
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  /** Sets up the screen from the cloud copy, then puts back anything this browser had not saved yet. */
  const startFrom = (data: { blogs: Blog[]; occasions: Occasion[]; settings: Partial<AgentSettings> | null; settingsVersion: number | null }, fromCache: boolean) => {
    const c = cloud.current;
    c.blogs = new Map(data.blogs.map((b) => [b.id, b]));
    c.occasions = new Map(data.occasions.map((o) => [o.id, o]));
    c.settings = data.settings ? mergeSettings(data.settings) : null;
    c.settingsVersion = data.settings ? data.settingsVersion : null;
    conflictsRef.current = [];
    setConflicts([]);
    let settings = c.settings ?? defaultSettings();
    let occasions = [...data.occasions];
    let blogs = [...data.blogs];
    const ob = readOutbox();
    removedBlogs.current = new Set(ob.removedBlogs);
    removedOcc.current = new Set(ob.removedOccasions);
    blogs = blogs.filter((b) => !removedBlogs.current.has(b.id));
    occasions = occasions.filter((o) => !removedOcc.current.has(o.id));
    const late: Array<() => void> = [];
    // changes made here while offline (or before the page was closed)
    for (const [id, p] of Object.entries(ob.blogs)) {
      const mine = p.mine as Blog;
      const theirs = c.blogs.get(id);
      const base = p.base as Blog | null;
      if (!theirs) {
        if (base) late.push(() => deletedElsewhere("blog", id, mine.title || "Untitled blog", nov(mine) as unknown as Record<string, unknown>));
        blogs = [...blogs.filter((b) => b.id !== id), base ? mine : { ...mine, version: undefined }];
        if (base) c.blogs.set(id, base);
      } else if (base && base.version === theirs.version) blogs = blogs.map((b) => (b.id === id ? { ...mine, version: theirs.version } : b));
      else late.push(() => reconcileBlog(base, mine, theirs));
    }
    if (ob.settings) {
      const mine = ob.settings.mine as AgentSettings;
      if (!c.settings) settings = mine;
      else if (ob.settings.baseVersion === c.settingsVersion) settings = mine;
      else late.push(() => reconcileSettings((ob.settings?.base as AgentSettings) ?? null, mine, c.settings as AgentSettings, c.settingsVersion ?? 1));
    }
    for (const [id, p] of Object.entries(ob.occasions)) {
      const mine = p.mine as Occasion;
      const theirs = c.occasions.get(id);
      const base = p.base as Occasion | null;
      if (!theirs) occasions = [...occasions.filter((o) => o.id !== id), base ? mine : { ...mine, version: undefined }];
      else if (base && base.version === theirs.version) occasions = occasions.map((o) => (o.id === id ? { ...mine, version: theirs.version } : o));
      else late.push(() => reconcileOcc(base, mine, theirs));
    }
    // A business profile / calendar / drafts saved in this browser before the shared database was ready:
    // adopted once, and only where the cloud does not already have them, so nothing shared is overwritten.
    const local = readLocalRaw();
    if (!c.settings && !ob.settings && local?.settings?.profile?.name) {
      settings = mergeSettings(local.settings);
      if (!occasions.length && local.occasions?.length) occasions = local.occasions;
    }
    const legacy = (local?.blogs ?? []).filter((b) => !b.existing && !c.blogs.has(b.id) && !removedBlogs.current.has(b.id) && !blogs.some((x) => x.id === b.id));
    if (legacy.length) {
      try {
        window.localStorage.setItem(`${KEY}.backup`, JSON.stringify(local));
      } catch {
        /* a backup is a bonus */
      }
      legacy.forEach((b) => legacyIds.current.add(b.id));
      blogs = [...blogs, ...legacy.map((b) => ({ ...b, version: undefined }))];
      toast({ title: `${legacy.length} draft${legacy.length > 1 ? "s" : ""} from this browser ${legacy.length > 1 ? "are" : "is"} being copied to the shared database` });
    }
    setLocalDrafts(legacyIds.current.size);
    setState({ blogs: [...existingWebsiteBlogs(settings.profile), ...blogs.filter((b) => !b.existing)], occasions, settings });
    setReason(null);
    setMode("shared");
    modeRef.current = "shared";
    setOffline(fromCache);
    // run the merges after the screen state exists
    setTimeout(() => {
      stateRef.current = { ...stateRef.current };
      late.forEach((f) => f());
      bump();
      if (!fromCache) writeCache();
      void tick();
    }, 0);
  };

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // ---- keep in step with other computers ----
  useEffect(() => {
    if (mode !== "shared") return;
    const go = () => {
      if (document.visibilityState !== "hidden") void tick();
    };
    const id = window.setInterval(go, 30000);
    window.addEventListener("online", go);
    window.addEventListener("focus", go);
    document.addEventListener("visibilitychange", go);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("online", go);
      window.removeEventListener("focus", go);
      document.removeEventListener("visibilitychange", go);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Pictures that were kept inside a blog (old browser-only copies) are moved to cloud storage, once, when online.
  useEffect(() => {
    if (mode !== "shared" || offline || migrated.current) return;
    const todo = stateRef.current.blogs.filter((b) => !b.existing && b.pictures.some((p) => isInlinePicture(p.src)));
    migrated.current = true;
    if (!todo.length) return;
    void (async () => {
      let moved = 0;
      let failed = 0;
      for (const b of todo) {
        for (const pic of b.pictures.filter((p) => isInlinePicture(p.src))) {
          try {
            const { src } = await saveBlogPicture(pic.src as string);
            setState((s) => ({ ...s, blogs: s.blogs.map((x) => (x.id === b.id ? { ...x, pictures: x.pictures.map((p) => (p.src === pic.src ? { ...p, src } : p)) } : x)) }));
            moved += 1;
          } catch {
            failed += 1;
          }
        }
      }
      scheduleFlush(0);
      if (moved) toast({ title: `${moved} picture${moved > 1 ? "s" : ""} moved to cloud storage` });
      if (failed) toast({ title: `${failed} picture${failed > 1 ? "s" : ""} could not be moved to cloud storage yet`, description: "They stay in the blog and will be tried again next time.", variant: "destructive" });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, offline]);

  // Local mode (shared storage not set up / no permission): keep a copy in this browser.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (mode !== "local") return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage can be blocked; the screen still works for this visit */
    }
  }, [state, mode]);

  /** Saves one blog right now (no waiting) and says whether it worked. */
  const saveBlogNow = useCallback(async (b: Blog): Promise<{ ok: boolean; pending?: boolean; message?: string }> => {
    window.clearTimeout(timers.current.flush);
    setState((s) => ({ ...s, blogs: s.blogs.map((x) => (x.id === b.id ? { ...b, version: x.version } : x)) }));
    if (modeRef.current === "shared") {
      stateRef.current = { ...stateRef.current, blogs: stateRef.current.blogs.map((x) => (x.id === b.id ? { ...b, version: x.version } : x)) };
      await flush();
      if (hasConflict("blog", b.id)) return { ok: false, message: "Someone else changed this blog at the same time. Choose which version to keep." };
      if (run.current.net) return { ok: true, pending: true, message: "There is no connection. It is kept on this computer and uploads when the connection returns." };
      if (run.current.error) return { ok: false, message: run.current.error };
      return { ok: true };
    }
    if (modeRef.current === "local") {
      try {
        const saved = readLocalRaw() ?? {};
        const others = (saved.blogs ?? []).filter((x) => x.id !== b.id);
        window.localStorage.setItem(KEY, JSON.stringify({ ...stateRef.current, ...saved, blogs: [...others, b] }));
        return { ok: true };
      } catch {
        return { ok: false, message: "This browser would not let the blog be saved." };
      }
    }
    return { ok: false, message: "The blogs are not loaded yet." };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changed = () => {
    if (modeRef.current === "shared") scheduleFlush();
  };

  const addBlog = useCallback((b: Blog) => {
    setState((s) => (s.blogs.some((x) => x.id === b.id) ? s : { ...s, blogs: [...s.blogs, b] }));
    if (modeRef.current === "shared") scheduleFlush(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateBlog = useCallback((id: string, patch: Partial<Blog> | ((b: Blog) => Blog)) => {
    setState((s) => ({
      ...s,
      blogs: s.blogs.map((b) => (b.id === id ? (typeof patch === "function" ? patch(b) : { ...b, ...patch }) : b)),
    }));
    changed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeBlog = useCallback((id: string) => {
    if (cloud.current.blogs.has(id) && modeRef.current === "shared") removedBlogs.current.add(id);
    setState((s) => ({ ...s, blogs: s.blogs.filter((b) => b.id !== id || b.existing) }));
    changed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSettings = useCallback((patch: Partial<AgentSettings>) => {
    setState((s) => {
      const settings = { ...s.settings, ...patch };
      // The list of blogs already on the website comes from the business profile.
      const blogs = "profile" in patch ? [...existingWebsiteBlogs(settings.profile), ...s.blogs.filter((b) => !b.existing)] : s.blogs;
      return { ...s, settings, blogs };
    });
    changed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setOccasions = useCallback((fn: (o: Occasion[]) => Occasion[]) => {
    const before = stateRef.current.occasions;
    const after = fn(before);
    if (modeRef.current === "shared") {
      before.filter((o) => !after.some((x) => x.id === o.id) && cloud.current.occasions.has(o.id)).forEach((o) => removedOcc.current.add(o.id));
      after.forEach((o) => removedOcc.current.delete(o.id));
    }
    stateRef.current = { ...stateRef.current, occasions: after };
    setState((s) => ({ ...s, occasions: after }));
    changed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function dropLegacyDraft(id: string) {
    try {
      const saved = readLocalRaw();
      if (saved?.blogs) window.localStorage.setItem(KEY, JSON.stringify({ ...saved, blogs: saved.blogs.filter((b) => b.id !== id) }));
    } catch {
      /* ignore */
    }
    setLocalDrafts(legacyIds.current.size);
  }

  /** Tries again to copy drafts saved in this browser into the shared database (safe to repeat: same ids, no copies). */
  const moveLocalToShared = useCallback(async (): Promise<number> => {
    const before = legacyIds.current.size;
    const drafts = localDraftsOf().filter((d) => !cloud.current.blogs.has(d.id) && !stateRef.current.blogs.some((b) => b.id === d.id));
    drafts.forEach((d) => legacyIds.current.add(d.id));
    if (drafts.length) setState((s) => ({ ...s, blogs: [...s.blogs, ...drafts.map((d) => ({ ...d, version: undefined }))] }));
    await flush();
    setLocalDrafts(legacyIds.current.size);
    return Math.max(0, before + drafts.length - legacyIds.current.size);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A person chooses what happens to a change two people made. */
  const resolveConflict = useCallback((key: string, choice: ConflictChoice) => {
    const c = conflictsRef.current.find((x) => x.key === key);
    if (!c) return;
    conflictsRef.current = conflictsRef.current.filter((x) => x.key !== key);
    setConflicts(conflictsRef.current);
    const v = c.theirsVersion;
    if (c.theirs === null) {
      if (choice === "mine") {
        if (c.kind === "blog") cloud.current.blogs.delete(c.id);
        if (c.kind === "occasion") cloud.current.occasions.delete(c.id);
        setState((s) => ({
          ...s,
          blogs: c.kind === "blog" ? s.blogs.map((b) => (b.id === c.id ? { ...b, version: undefined } : b)) : s.blogs,
          occasions: c.kind === "occasion" ? s.occasions.map((o) => (o.id === c.id ? { ...o, version: undefined } : o)) : s.occasions,
        }));
      } else {
        cloud.current.blogs.delete(c.id);
        cloud.current.occasions.delete(c.id);
        setState((s) => ({ ...s, blogs: s.blogs.filter((b) => b.id !== c.id), occasions: s.occasions.filter((o) => o.id !== c.id) }));
      }
    } else {
      const value = { ...(c.merged ?? c.theirs) } as Record<string, unknown>;
      if (choice === "mine") c.fields.forEach((f) => setPath(value, f, getPath(c.mine, f)));
      if (c.kind === "settings") setState((s) => ({ ...s, settings: value as unknown as AgentSettings }));
      else if (c.kind === "blog") {
        setState((s) => {
          const copy: Blog[] =
            choice === "copy" ? [{ ...(nov(c.mine as unknown as Blog) as Blog), id: crypto.randomUUID(), title: `${String(c.mine.title || "Untitled blog")} (my copy)`, status: "Draft", version: undefined }] : [];
          return { ...s, blogs: [...s.blogs.map((b) => (b.id === c.id ? ({ ...value, version: v } as unknown as Blog) : b)), ...copy] };
        });
      } else setState((s) => ({ ...s, occasions: s.occasions.map((o) => (o.id === c.id ? ({ ...value, version: v } as unknown as Occasion) : o)) }));
    }
    scheduleFlush(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncNow = () => tick();

  const savePhase: SavePhase = conflicts.length
    ? "conflict"
    : phase === "saving"
      ? "saving"
      : offline && pending > 0
        ? "offline"
        : phase === "error" && pending > 0
          ? "error"
          : pending > 0
            ? "unsaved"
            : "saved";

  return {
    state, mode, reason, retry, saveBlogNow, localDrafts, moveLocalToShared, addBlog, updateBlog, removeBlog, updateSettings, setOccasions,
    sync: { phase: savePhase, offline, pending, lastSavedAt, error: syncError, conflicts, resolveConflict, syncNow },
  };
}

export type BlogAgentApi = ReturnType<typeof useBlogAgentState>;
