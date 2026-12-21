import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Bookmark, BookmarkCheck, Download, ExternalLink, Loader2, MapPinned, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { listMarket, runMarketMap, setMarketState } from "./api";
import type { BizType, MarketRow } from "./types";

// Same lists the edge function uses; the function ignores anything not on its own list.
const CITIES = ["Mangaluru", "Udupi", "Manipal", "Puttur", "Mysuru", "Bengaluru", "Hubballi", "Belagavi", "Davanagere", "Shivamogga"];
const TYPE_LABEL: Record<BizType, string> = { clinic: "Clinic", brand: "Skin-care brand", salon: "Salon or spa", other: "Other" };
const SIZE_LABEL = { small: "Small (estimate)", mid: "Mid (estimate)", large: "Large (estimate)" } as const;

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;
function toCsv(rows: MarketRow[]): string {
  const head = ["Name", "Website", "Type", "City", "Treatments", "Doctors named", "Size (estimate)", "Address", "Emails", "Phones", "Leaders", "Source pages", "First seen", "Last seen"];
  const body = rows.map((r) => [
    r.name, `https://${r.domain}`, TYPE_LABEL[r.biz_type], r.city ?? "", r.treatments.join("; "), String(r.doctors), SIZE_LABEL[r.size_band], r.address ?? "",
    r.emails.join("; "), r.phones.join("; "), r.leaders.map((l) => `${l.name} (${l.title})`).join("; "), r.source_pages.join(" "),
    r.first_seen.slice(0, 10), r.last_seen.slice(0, 10),
  ].map(csvCell).join(","));
  return [head.map(csvCell).join(","), ...body].join("\r\n");
}

function download(rows: MarketRow[]) {
  const url = URL.createObjectURL(new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `skin-market-map-${format(new Date(), "yyyy-MM-dd")}.csv`; a.click();
  URL.revokeObjectURL(url);
}

function BizCard({ r, onChanged }: { r: MarketRow; onChanged: () => void }) {
  const state = useMutation({ mutationFn: (next: "new" | "saved" | "removed") => setMarketState(r.id, next), onSuccess: onChanged, onError: (e: Error) => toast.error(e.message) });
  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-semibold leading-snug">{r.name}</h3>
            <a href={`https://${r.domain}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink className="h-3 w-3" />{r.domain}
            </a>
          </div>
          <div className="flex flex-wrap gap-1">
            <Badge variant="secondary">{TYPE_LABEL[r.biz_type]}</Badge>
            {r.city && <Badge variant="outline">{r.city}</Badge>}
            <Badge variant="outline" title="Guessed from the website: doctors named and branch hints. Not a revenue figure.">{SIZE_LABEL[r.size_band]}</Badge>
          </div>
        </div>
        {r.treatments.length > 0 && <p className="text-sm"><span className="font-medium">Treatments on its site: </span>{r.treatments.join(", ")}</p>}
        {r.doctors > 0 && <p className="text-xs text-muted-foreground">{r.doctors} doctor name{r.doctors === 1 ? "" : "s"} shown on the site.</p>}
        {r.leaders.length > 0 && <p className="text-sm"><span className="font-medium">Published team: </span>{r.leaders.map((l) => `${l.name}, ${l.title}`).join("; ")}</p>}
        <div className="text-sm text-muted-foreground">
          {r.address && <p>{r.address}</p>}
          {(r.emails.length > 0 || r.phones.length > 0) && <p>{[...r.emails, ...r.phones].join(" · ")}</p>}
        </div>
        <p className="text-xs text-muted-foreground">Published by the business itself. Read from:{" "}
          {r.source_pages.slice(0, 3).map((u, i) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{i ? ", " : ""}{new URL(u).pathname}</a>)}
          {" · seen "}{format(new Date(r.last_seen), "d MMM yyyy")}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant={r.state === "saved" ? "secondary" : "outline"} onClick={() => state.mutate(r.state === "saved" ? "new" : "saved")} disabled={state.isPending}>
            {r.state === "saved" ? <BookmarkCheck className="mr-1 h-3.5 w-3.5" /> : <Bookmark className="mr-1 h-3.5 w-3.5" />}{r.state === "saved" ? "Saved" : "Save"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => state.mutate("removed")} disabled={state.isPending} title="Hides it and keeps it out of future runs">
            <Trash2 className="mr-1 h-3.5 w-3.5" />Remove from list
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function MarketMapPanel() {
  const qc = useQueryClient();
  const [city, setCity] = useState("all");
  const [type, setType] = useState("all");
  const [treatment, setTreatment] = useState("all");
  const [runCity, setRunCity] = useState("Mangaluru");
  const [size, setSize] = useState("20");
  const [notes, setNotes] = useState<string[]>([]);
  const list = useQuery({ queryKey: ["signal-market"], queryFn: listMarket });
  const run = useMutation({
    mutationFn: () => runMarketMap({ cities: runCity === "all" ? [] : [runCity], max_searches: Number(size) }),
    onSuccess: (r) => { setNotes(r.notes ?? []); qc.invalidateQueries({ queryKey: ["signal-market"] }); toast.success(`Done: ${(r.stats as { shown?: number }).shown ?? 0} businesses read`); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rows = list.data ?? [];
  const allTreatments = useMemo(() => [...new Set(rows.flatMap((r) => r.treatments))].sort(), [rows]);
  const shown = useMemo(() => rows.filter((r) =>
    (city === "all" || r.city === city) && (type === "all" || r.biz_type === type) && (treatment === "all" || r.treatments.includes(treatment))), [rows, city, type, treatment]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight md:text-2xl"><MapPinned className="h-6 w-6 text-primary" /> Skin market map: who offers what, in Karnataka</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Lists skin clinics, skin-care brands and salons found by searching "{`<type> in <city>`}", then reading each business's own website. It shows what each
          offers, how big it looks, and the contacts it publishes itself. It never visits Instagram, LinkedIn or Practo, and it holds no patient or individual data.
          Sizes and types are guesses from the site, so treat every row as a lead to verify.
        </p>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Find more businesses</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 md:max-w-xl">
            <div className="space-y-1">
              <Label className="text-xs">City</Label>
              <Select value={runCity} onValueChange={setRunCity}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All cities (spread across the list)</SelectItem>
                  {CITIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Searches this run</Label>
              <Select value={size} onValueChange={setSize}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="9">9 (one city, every type)</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="40">40 (the most per run)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={() => run.mutate()} disabled={run.isPending}>
              {run.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPinned className="mr-2 h-4 w-4" />}
              {run.isPending ? "Searching and reading sites…" : "Find skin businesses"}
            </Button>
            {run.isPending && <span className="text-xs text-muted-foreground">Can take up to two minutes. Searches already run in the last 60 days are skipped.</span>}
          </div>
        </CardContent>
      </Card>
      {notes.length > 0 && <Card className="border-dashed"><CardContent className="space-y-1 py-3 text-xs text-muted-foreground">{notes.map((n) => <p key={n}>{n}</p>)}</CardContent></Card>}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs">City</Label>
          <Select value={city} onValueChange={setCity}><SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem>{CITIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Type</Label>
          <Select value={type} onValueChange={setType}><SelectTrigger className="h-9 w-44"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem>{(Object.keys(TYPE_LABEL) as BizType[]).map((t) => <SelectItem key={t} value={t}>{TYPE_LABEL[t]}</SelectItem>)}</SelectContent></Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Treatment</Label>
          <Select value={treatment} onValueChange={setTreatment}><SelectTrigger className="h-9 w-48"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem>{allTreatments.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
        </div>
        <Button variant="outline" size="sm" disabled={!shown.length} onClick={() => download(shown)}><Download className="mr-1 h-3.5 w-3.5" />Download CSV ({shown.length})</Button>
      </div>
      {list.isLoading
        ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}</div>
        : !shown.length ? <p className="py-10 text-center text-sm text-muted-foreground">{rows.length ? "Nothing matches these filters." : "No businesses yet. Run a search above."}</p>
        : <div className="space-y-3">{shown.map((r) => <BizCard key={r.id} r={r} onChanged={() => qc.invalidateQueries({ queryKey: ["signal-market"] })} />)}</div>}
    </div>
  );
}
