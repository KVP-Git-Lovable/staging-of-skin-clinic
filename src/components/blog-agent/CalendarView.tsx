import { useMemo, useState } from "react";
import { CalendarDays, List, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import CalendarGrid from "./CalendarGrid";
import { daysAway, fmtDate, isActive, nextOccurrence, startWritingOn } from "./occasions";
import type { BlogAgentApi } from "./store";
import type { Occasion } from "./types";

type View = "calendar" | "list";
const VIEW_KEY = "blogAgent.calendarView";

export default function CalendarView({ api, onOpenBlog }: { api: BlogAgentApi; onOpenBlog?: (id: string) => void }) {
  const { occasions } = api.state;
  // The month calendar is the default. The list is an option, and the choice is remembered in this browser.
  const [view, setViewState] = useState<View>(() => {
    try {
      return window.localStorage.getItem(VIEW_KEY) === "list" ? "list" : "calendar";
    } catch {
      return "calendar";
    }
  });
  const setView = (v: View) => {
    setViewState(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* the choice just is not remembered */
    }
  };
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", date: "", lead: 21 });

  const rows = useMemo(
    () =>
      occasions
        .map((o) => ({ o, next: nextOccurrence(o) }))
        .sort((a, b) => (a.next?.start ?? "9999") < (b.next?.start ?? "9999") ? -1 : 1),
    [occasions],
  );
  const patch = (id: string, p: Partial<Occasion>) => api.setOccasions((list) => list.map((o) => (o.id === id ? { ...o, ...p } : o)));

  const add = () => {
    if (!draft.name.trim() || !draft.date) return;
    api.setOccasions((list) => [
      ...list,
      { id: `custom-${Date.now().toString(36)}`, name: draft.name.trim(), date: draft.date, until: "", yearly: false, lead: draft.lead, on: true, conf: "Confirmed", region: "Your own", fit: "", custom: true },
    ]);
    setDraft({ name: "", date: "", lead: 21 });
    setAdding(false);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="text-base">Calendar</CardTitle>
          <CardDescription>
            Dates the agent plans blogs around, sorted by date. "Please check" dates are a starting list. Confirm them before a blog depends on them.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5" role="group" aria-label="Calendar view">
            <Button type="button" size="sm" variant={view === "calendar" ? "default" : "ghost"} className="gap-1" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>
              <CalendarDays className="h-4 w-4" /> Calendar
            </Button>
            <Button type="button" size="sm" variant={view === "list" ? "default" : "ghost"} className="gap-1" aria-pressed={view === "list"} onClick={() => setView("list")}>
              <List className="h-4 w-4" /> List
            </Button>
          </div>
          <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => setAdding((v) => !v)}>
            <Plus className="h-4 w-4" /> Add your own date
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {adding && (
          <div className="grid gap-3 rounded-md border p-3 md:grid-cols-4">
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="ba-on">Name</Label>
              <Input id="ba-on" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="For example: Store anniversary" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ba-od">Date</Label>
              <Input id="ba-od" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ba-ol">Start writing (days before)</Label>
              <Input id="ba-ol" type="number" min={1} max={120} value={draft.lead} onChange={(e) => setDraft({ ...draft, lead: Number(e.target.value) || 21 })} />
            </div>
            <div className="md:col-span-4"><Button type="button" size="sm" onClick={add}>Save date</Button></div>
          </div>
        )}
        {view === "calendar" && <CalendarGrid api={api} onOpenBlog={onOpenBlog} />}
        {view === "list" && (
        <div className="divide-y">
          {rows.map(({ o, next }) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-[14rem]">
                <div className="flex flex-wrap items-center gap-2">
                  <b>{o.name}</b>
                  {isActive(o) && <Badge>Start writing now</Badge>}
                  <Badge variant={o.conf === "Confirmed" ? "secondary" : "outline"}>{o.conf}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">
                  {next ? `${fmtDate(next.start)}${next.end !== next.start ? ` to ${fmtDate(next.end)}` : ""} · in ${Math.max(daysAway(next.start), 0)} days · start writing ${fmtDate(startWritingOn(next.start, o.lead))}` : "Date not set yet. Add it to use this occasion."}
                </div>
                <div className="text-xs text-muted-foreground">{o.region}{o.fit ? ` · ${o.fit}` : ""}</div>
              </div>
              <div className="flex items-center gap-3">
                <div className="space-y-1">
                  <Label htmlFor={`lead-${o.id}`} className="text-xs">Days before</Label>
                  <Input id={`lead-${o.id}`} type="number" min={1} max={120} value={o.lead} onChange={(e) => patch(o.id, { lead: Number(e.target.value) || 21 })} className="h-8 w-20" />
                </div>
                {!o.date && (
                  <div className="space-y-1">
                    <Label htmlFor={`d-${o.id}`} className="text-xs">Date</Label>
                    <Input id={`d-${o.id}`} type="date" onChange={(e) => patch(o.id, { date: e.target.value, conf: "Please check" })} className="h-8" />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Switch checked={o.on} onCheckedChange={(v) => patch(o.id, { on: v })} aria-label={`Plan blogs for ${o.name}`} />
                  <span className="text-xs">{o.on ? "On" : "Off"}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </CardContent>
    </Card>
  );
}
