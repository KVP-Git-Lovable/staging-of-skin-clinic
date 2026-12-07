import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/hooks/use-toast";
import { deleteBlogRow, deleteOccasionRows, fetchShared, saveBlog, saveOccasions, saveSettings } from "./api";
import { defaultOccasions, defaultSettings, existingWebsiteBlogs } from "./defaults";
import type { AgentSettings, AgentState, Blog, Occasion } from "./types";

// The agent saves to the shared database when it is set up and you are allowed to use it.
// Until then, or if it cannot be reached, it falls back to saving in this browser
// (localStorage) so the tab keeps working. Nothing is sent to the website either way.
const KEY = "blogAgent.v1";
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

export function useBlogAgentState() {
  const [state, setState] = useState<AgentState>(load);
  const [mode, setMode] = useState<StorageMode>("loading");
  const [reason, setReason] = useState<LocalReason | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [localDrafts, setLocalDrafts] = useState<number>(() => localDraftsOf().length);
  const stateRef = useRef(state);
  stateRef.current = state;
  const modeRef = useRef<StorageMode>("loading");
  modeRef.current = mode;
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const warned = useRef(false);

  const fail = useCallback((what: string, error?: { message?: string } | null) => {
    if (warned.current) return;
    warned.current = true;
    toast({ title: `Could not save ${what} to the shared database`, description: error?.message ?? "Please try again.", variant: "destructive" });
    window.setTimeout(() => {
      warned.current = false;
    }, 8000);
  }, []);

  // First load: try the shared database. A temporary network problem is retried, and is never
  // treated as "save in this browser", so blogs do not seem to vanish or split between computers.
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
            let occasions = data.occasions;
            let settings = mergeSettings(data.settings);
            // A business profile saved in this browser before the shared database was ready is kept:
            // it is adopted once, only when the shared database has no settings yet, so nothing shared is overwritten.
            const local = readLocalRaw();
            const adoptSettings = !data.settings && !!local?.settings?.profile?.name;
            const adoptOccasions = adoptSettings && occasions.length === 0 && !!local?.occasions?.length;
            if (adoptSettings) settings = mergeSettings(local?.settings);
            if (adoptOccasions) occasions = local?.occasions ?? occasions;
            setState({ blogs: [...existingWebsiteBlogs(settings.profile), ...data.blogs], occasions, settings });
            if (adoptSettings) void saveSettings(settings).then((r: { error?: { message?: string } }) => r?.error && fail("the settings", r.error));
            if (adoptOccasions) void saveOccasions(occasions).then((r: { error?: { message?: string } }) => r?.error && fail("the calendar", r.error));
            setReason(null);
            setMode("shared");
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
      if (!cancelled) {
        setReason("network");
        setMode("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fail, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // Local mode: keep a copy in this browser.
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

  const later = (key: string, fn: () => void, ms = 600) => {
    window.clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  };

  const persistBlog = useCallback(
    (id: string, immediate = false) => {
      if (modeRef.current !== "shared") return;
      const run = () => {
        const b = stateRef.current.blogs.find((x) => x.id === id);
        if (b && !b.existing) void saveBlog(b).then((r: { error?: { message?: string } }) => r?.error && fail("the blog", r.error));
      };
      if (immediate) setTimeout(run, 0);
      else later(`blog:${id}`, run);
    },
    [fail],
  );

  /** Saves one blog right now (no waiting) and says whether it worked. */
  const saveBlogNow = useCallback(async (b: Blog): Promise<{ ok: boolean; message?: string }> => {
    window.clearTimeout(timers.current[`blog:${b.id}`]);
    setState((s) => ({ ...s, blogs: s.blogs.map((x) => (x.id === b.id ? b : x)) }));
    if (modeRef.current === "shared") {
      try {
        const r = (await saveBlog(b)) as { error?: { message?: string } };
        return r?.error ? { ok: false, message: r.error.message ?? "The shared database did not accept it." } : { ok: true };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : "The shared database could not be reached." };
      }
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
  }, []);

  const addBlog = useCallback(
    (b: Blog) => {
      setState((s) => ({ ...s, blogs: [...s.blogs, b] }));
      persistBlog(b.id, true);
    },
    [persistBlog],
  );

  const updateBlog = useCallback(
    (id: string, patch: Partial<Blog> | ((b: Blog) => Blog)) => {
      setState((s) => ({
        ...s,
        blogs: s.blogs.map((b) => (b.id === id ? (typeof patch === "function" ? patch(b) : { ...b, ...patch }) : b)),
      }));
      persistBlog(id);
    },
    [persistBlog],
  );

  const removeBlog = useCallback(
    (id: string) => {
      setState((s) => ({ ...s, blogs: s.blogs.filter((b) => b.id !== id || b.existing) }));
      if (modeRef.current === "shared") void deleteBlogRow(id).then((r: { error?: { message?: string } }) => r?.error && fail("the change", r.error));
    },
    [fail],
  );

  const updateSettings = useCallback(
    (patch: Partial<AgentSettings>) => {
      setState((s) => {
        const settings = { ...s.settings, ...patch };
        // The list of blogs already on the website comes from the business profile.
        const blogs = "profile" in patch ? [...existingWebsiteBlogs(settings.profile), ...s.blogs.filter((b) => !b.existing)] : s.blogs;
        return { ...s, settings, blogs };
      });
      if (modeRef.current === "shared") {
        later("settings", () => void saveSettings(stateRef.current.settings).then((r: { error?: { message?: string } }) => r?.error && fail("the settings", r.error)));
      }
    },
    [fail],
  );

  const setOccasions = useCallback(
    (fn: (o: Occasion[]) => Occasion[]) => {
      const before = stateRef.current.occasions;
      const after = fn(before);
      setState((s) => ({ ...s, occasions: after }));
      if (modeRef.current === "shared") {
        const removed = before.filter((o) => !after.some((x) => x.id === o.id)).map((o) => o.id);
        if (removed.length) void deleteOccasionRows(removed).then((r: { error?: { message?: string } }) => r?.error && fail("the calendar", r.error));
        later("occasions", () => void saveOccasions(stateRef.current.occasions).then((r: { error?: { message?: string } }) => r?.error && fail("the calendar", r.error)));
      }
    },
    [fail],
  );

  /** Copies drafts that were saved in this browser into the shared database. */
  const moveLocalToShared = useCallback(async (): Promise<number> => {
    const drafts = localDraftsOf();
    let moved = 0;
    const added: Blog[] = [];
    for (const d of drafts) {
      const copy: Blog = { ...d, id: crypto.randomUUID(), existing: false };
      const res = await saveBlog(copy);
      if (res?.error) {
        fail("the drafts", res.error);
        break;
      }
      added.push(copy);
      moved += 1;
    }
    if (moved === drafts.length) {
      try {
        const saved = readLocalRaw() ?? {};
        window.localStorage.setItem(KEY, JSON.stringify({ ...saved, blogs: [] }));
      } catch {
        /* ignore */
      }
      setLocalDrafts(0);
    } else {
      setLocalDrafts(drafts.length - moved);
    }
    if (added.length) setState((s) => ({ ...s, blogs: [...s.blogs, ...added] }));
    return moved;
  }, [fail]);

  return { state, mode, reason, retry, saveBlogNow, localDrafts, moveLocalToShared, addBlog, updateBlog, removeBlog, updateSettings, setOccasions };
}

export type BlogAgentApi = ReturnType<typeof useBlogAgentState>;
