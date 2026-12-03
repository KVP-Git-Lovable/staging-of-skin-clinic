import { useMemo, useState } from "react";
import { addDays, addMonths, eachDayOfInterval, endOfMonth, format, isSameMonth, parseISO, startOfMonth, startOfWeek, endOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { fmtDate, occurrencesBetween, startWritingOn, todayISO } from "./occasions";
import type { BlogAgentApi } from "./store";
import type { Occasion } from "./types";

type Kind = "day" | "season" | "start" | "blog";
interface Ev {
  kind: Kind;
  label: string;
  occasion?: Occasion;
  blogId?: string;
}

const KIND_STYLE: Record<Kind, string> = {
  day: "bg-primary/15 text-primary",
  season: "bg-muted text-muted-foreground",
  start: "bg-amber-100 text-amber-800",
  blog: "bg-green-100 text-green-800",
};

export default function CalendarGrid({ api, onOpenBlog }: { api: BlogAgentApi; onOpenBlog?: (id: string) => void }) {
  const { occasions, blogs } = api.state;
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const [picked, setPicked] = useState<string | null>(todayISO());
  const patch = (id: string, p: Partial<Occasion>) => api.setOccasions((list) => list.map((o) => (o.id === id ? { ...o, ...p } : o)));

  const days = useMemo(() => eachDayOfInterval({ start: startOfWeek(cursor, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }) }), [cursor]);
  const from = format(days[0], "yyyy-MM-dd");
  const to = format(days[days.length - 1], "yyyy-MM-dd");

  // All markers for the visible weeks, keyed by day.
  const events = useMemo(() => {
    const map: Record<string, Ev[]> = {};
    const add = (k: string, e: Ev) => {
      (map[k] ??= []).push(e);
    };
    for (const o of occasions) {
      if (!o.on) continue;
      for (const oc of occurrencesBetween(o, from, format(addDays(parseISO(to), 130), "yyyy-MM-dd"))) {
        const sw = startWritingOn(oc.start, o.lead);
        if (sw >= from && sw <= to) add(sw, { kind: "start", label: `Start: ${o.name}`, occasion: o });
        if (oc.start >= from && oc.start <= to) add(oc.start, { kind: oc.end > oc.start ? "season" : "day", label: oc.end > oc.start ? `${o.name} starts` : o.name, occasion: o });
        if (oc.end > oc.start) {
          // Mark the days inside a season, lightly.
          for (const d of days) {
            const k = format(d, "yyyy-MM-dd");
            if (k > oc.start && k <= oc.end) add(k, { kind: "season", label: o.name, occasion: o });
          }
        }
      }
    }
    for (const b of blogs) {
      if (b.existing || !b.date) continue;
      if (b.date >= from && b.date <= to) add(b.date, { kind: "blog", label: `${b.status === "Ready" ? "Ready" : "Draft"}: ${b.title}`, blogId: b.id });
    }
    return map;
  }, [occasions, blogs, from, to, days]);

  const today = todayISO();
  const pickedEvents = picked ? (events[picked] ?? []) : [];
  const seen = new Set<string>();
  const detail = pickedEvents.filter((e) => {
    const key = `${e.kind}:${e.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const dow = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button type="button" size="icon" variant="outline" aria-label="Previous month" onClick={() => setCursor((c) => addMonths(c, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button type="button" size="icon" variant="outline" aria-label="Next month" onClick={() => setCursor((c) => addMonths(c, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <h3 className="ml-2 text-lg font-semibold">{format(cursor, "MMMM yyyy")}</h3>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setCursor(startOfMonth(new Date()));
            setPicked(today);
          }}
        >
          Today
        </Button>
      </div>

      <div className="overflow-x-auto">
        <div className="grid min-w-[44rem] grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
          {dow.map((d) => (
            <div key={d} className="bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
              {d}
            </div>
          ))}
          {days.map((d) => {
            const k = format(d, "yyyy-MM-dd");
            const list = (events[k] ?? []).filter((e, i, a) => a.findIndex((x) => x.kind === e.kind && x.label === e.label) === i);
            const shown = list.filter((e) => e.kind !== "season" || e.label.endsWith("starts")).slice(0, 3);
            const inSeason = list.some((e) => e.kind === "season" && !e.label.endsWith("starts"));
            const extra = list.filter((e) => e.kind !== "season" || e.label.endsWith("starts")).length - shown.length;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setPicked(k)}
                aria-label={`${format(d, "d MMMM yyyy")}${list.length ? `, ${list.length} items` : ""}`}
                aria-pressed={picked === k}
                className={`min-h-[5.5rem] bg-background p-1 text-left align-top transition-colors hover:bg-accent/40 ${isSameMonth(d, cursor) ? "" : "opacity-50"} ${inSeason ? "bg-muted/60" : ""} ${picked === k ? "ring-2 ring-inset ring-primary" : ""}`}
              >
                <div className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${k === today ? "bg-primary text-primary-foreground" : ""}`}>{format(d, "d")}</div>
                <div className="space-y-0.5">
                  {shown.map((e, i) => (
                    <div key={i} className={`truncate rounded px-1 text-[11px] leading-5 ${KIND_STYLE[e.kind]}`}>
                      {e.label}
                    </div>
                  ))}
                  {extra > 0 && <div className="px-1 text-[11px] text-muted-foreground">+{extra} more</div>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><span className={`h-3 w-3 rounded ${KIND_STYLE.day}`} /> Festival or date</span>
        <span className="flex items-center gap-1"><span className={`h-3 w-3 rounded ${KIND_STYLE.start}`} /> Start writing</span>
        <span className="flex items-center gap-1"><span className={`h-3 w-3 rounded ${KIND_STYLE.blog}`} /> Planned blog</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-muted" /> Season</span>
      </div>

      {picked && (
        <div className="space-y-2 rounded-md border p-3">
          <div className="text-sm font-medium">{fmtDate(picked)}</div>
          {detail.length === 0 && <p className="text-sm text-muted-foreground">Nothing planned on this day.</p>}
          {detail.map((e, i) => (
            <div key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-2 text-sm">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded px-1.5 py-0.5 text-xs ${KIND_STYLE[e.kind]}`}>{e.kind === "start" ? "Start writing" : e.kind === "blog" ? "Planned blog" : e.kind === "season" ? "Season" : "Date"}</span>
                  <b>{e.occasion?.name ?? e.label}</b>
                  {e.occasion && <Badge variant={e.occasion.conf === "Confirmed" ? "secondary" : "outline"}>{e.occasion.conf}</Badge>}
                </div>
                {e.occasion && <div className="text-xs text-muted-foreground">{e.occasion.region}{e.occasion.fit ? ` · ${e.occasion.fit}` : ""}</div>}
              </div>
              {e.occasion && (
                <div className="flex items-center gap-3">
                  <div className="space-y-1">
                    <Label htmlFor={`gl-${e.occasion.id}`} className="text-xs">Days before</Label>
                    <Input id={`gl-${e.occasion.id}`} type="number" min={1} max={120} value={e.occasion.lead} onChange={(ev) => patch(e.occasion!.id, { lead: Number(ev.target.value) || 21 })} className="h-8 w-20" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={e.occasion.on} onCheckedChange={(v) => patch(e.occasion!.id, { on: v })} aria-label={`Plan blogs for ${e.occasion.name}`} />
                    <span className="text-xs">{e.occasion.on ? "On" : "Off"}</span>
                  </div>
                </div>
              )}
              {e.blogId && onOpenBlog && (
                <Button type="button" size="sm" variant="outline" onClick={() => onOpenBlog(e.blogId!)}>
                  Open blog
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
