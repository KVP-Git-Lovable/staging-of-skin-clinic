import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import AdvancedSettings from "./AdvancedSettings";
import BusinessProfileCard from "./BusinessProfileCard";
import { inr } from "./cost";
import { QUALITIES, QUALITY_LABEL, applyLevel, describeLevel, estimateRun, levelOf, runChoices, withinLimits, type Quality } from "./policy";
import { rulesFor } from "./rules";
import type { BlogAgentApi } from "./store";
import TopicTypesCard from "./TopicTypesCard";
import type { PolicyApi } from "./use-policy";

const sel = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

/**
 * Settings, in two levels. This page is for the person who runs the Blog Agent: a few plain
 * choices. What each quality level means, the limits and the prices are decided by an admin in
 * the Advanced card at the bottom, which only admins see.
 */
export default function SettingsView({ api, policyApi }: { api: BlogAgentApi; policyApi: PolicyApi }) {
  const s = api.state.settings;
  const up = api.updateSettings;
  const { policy, isAdmin, month } = policyApi;
  const level = levelOf(s);
  const limits = withinLimits(s, policy);
  const rules = rulesFor(s.profile?.kind);
  const chooseLevel = (q: Quality) => up(applyLevel(q, policy, s.links));
  const warnAt = Math.min(20, policy.limits.maxRunCapInr);

  return (
    <div className="space-y-6">
      <BusinessProfileCard api={api} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">How the agent writes</CardTitle>
          <CardDescription>Choose a quality level. Everything else about the AI is set for you.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div role="radiogroup" aria-label="Quality level" className="grid gap-3 md:grid-cols-3">
            {QUALITIES.map((q) => {
              const b = policy.levels[q];
              const est = estimateRun(b, policy.rates);
              const on = q === level;
              return (
                <button
                  key={q}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-testid={`quality-${q}`}
                  onClick={() => chooseLevel(q)}
                  className={`rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{QUALITY_LABEL[q]}</span>
                    {on && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">Chosen</span>}
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {describeLevel(b).map((line) => <li key={line}>{line}</li>)}
                  </ul>
                  <div className="mt-2 text-xs">
                    About <b>{inr(est.quickInr)}</b> a run{est.deepInr > est.quickInr ? <>, up to <b>{inr(est.deepInr)}</b> with AI pictures</> : null}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">A run writes two drafts. The costs are estimates, not a bill.</p>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ba-style">Writing style</Label>
              <select id="ba-style" className={sel} value={s.style} onChange={(e) => up({ style: e.target.value })}>
                {[...new Set([s.style, "Warm and elegant", "Simple and expert", "Friendly"])].filter(Boolean).map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ba-lang">Language</Label>
              <select id="ba-lang" className={sel} value={s.language} onChange={(e) => up({ language: e.target.value })}>
                {["English", "Kannada", "Hindi"].map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Words and links</CardTitle>
          <CardDescription>Search phrases the agent can use, and words it must use or never use.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="ba-phr">Search phrases (separate with commas)</Label>
            <Textarea id="ba-phr" rows={2} value={s.phrases} onChange={(e) => up({ phrases: e.target.value })} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ba-use">Words to use where natural</Label>
              <Input id="ba-use" value={s.useWords} onChange={(e) => up({ useWords: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ba-avoid">Words never to use</Label>
              <Input id="ba-avoid" value={s.avoidWords} onChange={(e) => up({ avoidWords: e.target.value })} />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <div className="text-sm font-medium">Link page names automatically</div>
              <div className="text-xs text-muted-foreground">Words from your link list (Your business) link to your pages. First mention only, up to {s.links.max} in a blog.</div>
            </div>
            <Switch checked={s.links.on} onCheckedChange={(v) => up({ links: { ...s.links, on: v } })} aria-label="Link page names automatically" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4" /> Safety</CardTitle>
          <CardDescription>What the agent always follows, and who signs off a blog.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1 md:max-w-sm">
            <Label htmlFor="ba-appr">Who approves a blog</Label>
            <select id="ba-appr" className={sel} value={s.approver} onChange={(e) => up({ approver: e.target.value as "writer" | "manager" })}>
              <option value="writer">The writer</option>
              <option value="manager">A manager first</option>
            </select>
          </div>
          <div className="rounded-md border bg-muted/30 p-3" data-testid="fixed-rules">
            <div className="text-sm font-medium">The agent always follows these ({rules.label})</div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {rules.rules.map((r) => <li key={r}>{r}</li>)}
              {rules.disclaimer && <li>Adds this to every blog: "{rules.disclaimer}"</li>}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              These rules cannot be switched off here. They follow the business type chosen in Your business. Add your own in "Words never to use" above and in the never-say list in Your business.
            </p>
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <div className="text-sm font-medium">Let the agent publish by itself</div>
              <div className="text-xs text-muted-foreground">Not available. Publishing to the website is not connected yet, so a person always decides.</div>
            </div>
            <Switch checked={false} disabled aria-label="Let the agent publish by itself" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Spending</CardTitle>
          <CardDescription>How much one run of the Blog Agent button may spend, and how often it may run.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1 md:col-span-2">
            <Label htmlFor="ba-cap">Spending cap for one run: about ₹{limits.runCapInr}</Label>
            <input id="ba-cap" type="range" min={1} max={policy.limits.maxRunCapInr} step={1} value={limits.runCapInr} onChange={(e) => up({ runCapInr: Number(e.target.value) })} className="w-full md:max-w-md" />
            <p className="text-xs text-muted-foreground">An estimate, not a bill. A run stops starting paid steps once it reaches this (the server checks it too), and finished drafts are always kept. The most you can set is ₹{policy.limits.maxRunCapInr}.</p>
            {limits.runCapInr > warnAt && (
              <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900" role="alert" data-testid="cap-warning">
                Warning: a cap above ₹{warnAt} lets one run spend more than usual. Most runs cost far less than that. Raise it only if you need Deep mode with AI pictures.
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ba-runs">Most runs a day</Label>
            <select id="ba-runs" className={sel} value={limits.dailyRuns} onChange={(e) => up({ dailyRuns: Number(e.target.value) })}>
              {[...new Set([...runChoices(policy), limits.dailyRuns])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          <div className="rounded-md border bg-muted/30 p-3 text-sm" data-testid="month-spend">
            <div className="font-medium">This month</div>
            <div className="text-muted-foreground">
              {month
                ? month.runs || month.inr
                  ? `About ${inr(month.inr)} in ${month.runs} run${month.runs === 1 ? "" : "s"}${month.source === "server" && month.calls ? ` (${month.calls} AI call${month.calls === 1 ? "" : "s"}, including editing by hand)` : ""}.`
                  : "No runs yet this month."
                : "Not available yet."}{" "}
              {month?.source === "server" ? "An estimate from the server's record." : "An estimate from the run log."}
              {policy.limits.monthlyLimitInr ? ` The limit for a month is ${inr(policy.limits.monthlyLimitInr)}; when it is reached the AI stops until next month.` : ""}
            </div>
          </div>
        </CardContent>
      </Card>

      <TopicTypesCard api={api} />

      {isAdmin && <AdvancedSettings api={api} policyApi={policyApi} />}
    </div>
  );
}
