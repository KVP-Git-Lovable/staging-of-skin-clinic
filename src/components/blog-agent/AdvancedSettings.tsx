import { useEffect, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { inr } from "./cost";
import { DEFAULT_MODEL, QUALITIES, QUALITY_LABEL, RUN_CHOICES, applyLevel, defaultPolicy, estimateRun, isModelId, levelOf, withinLimits, type AgentPolicy, type Creativity, type LevelBundle, type Quality, type Rates } from "./policy";
import type { BlogAgentApi } from "./store";
import type { PolicyApi } from "./use-policy";

const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/**
 * Advanced settings, for admins only (the page shows this card to admins, and the database
 * refuses a save from anyone else). An admin decides what each quality level means, the highest
 * limits the plain page may reach, and the prices behind the cost estimates.
 */
export default function AdvancedSettings({ api, policyApi }: { api: BlogAgentApi; policyApi: PolicyApi }) {
  const { policy, save } = policyApi;
  const [draft, setDraft] = useState<AgentPolicy>(policy);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(policy), [policy]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(policy);

  const setLevel = (q: Quality, patch: Partial<LevelBundle>) => setDraft((d) => ({ ...d, levels: { ...d.levels, [q]: { ...d.levels[q], ...patch } } }));
  const setLimit = (patch: Partial<AgentPolicy["limits"]>) => setDraft((d) => ({ ...d, limits: { ...d.limits, ...patch } }));
  const setRate = (patch: Partial<Rates>) => setDraft((d) => ({ ...d, rates: { ...d.rates, ...patch } }));
  const setImage = (k: keyof Rates["imageUsd"], v: number) => setDraft((d) => ({ ...d, rates: { ...d.rates, imageUsd: { ...d.rates.imageUsd, [k]: v } } }));
  const n = (v: string) => (v.trim() === "" ? 0 : Number(v));
  const setAi = (patch: Partial<AgentPolicy["ai"]>) => setDraft((d) => ({ ...d, ai: { ...d.ai, ...patch } }));
  const modelOk = isModelId(draft.ai.model);

  const onSave = async () => {
    setBusy(true);
    const res = await save(draft);
    setBusy(false);
    if (!res.ok || !res.policy) {
      toast({ title: "Not saved", description: res.error, variant: "destructive" });
      return;
    }
    // The level in use takes its new values straight away, and the cap and runs a day come under the new limits.
    const s = api.state.settings;
    api.updateSettings({ ...applyLevel(levelOf(s), res.policy, s.links), ...withinLimits(s, res.policy) });
    toast({ title: "Advanced settings saved", description: "They apply to everyone who uses the Blog Agent." });
  };

  return (
    <Card data-testid="advanced-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Lock className="h-4 w-4" /> Advanced (admins only)</CardTitle>
        <CardDescription>What each quality level means, the limits of the Spending card, and the prices used for estimates. Other users do not see this card.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <div className="mb-2 text-sm font-medium">Quality levels</div>
          <div className="grid gap-3 lg:grid-cols-3">
            {QUALITIES.map((q) => {
              const b = draft.levels[q];
              const est = estimateRun(b, draft.rates);
              const id = (k: string) => `adv-${q}-${k}`;
              return (
                <div key={q} className="space-y-3 rounded-lg border p-3" data-testid={`adv-level-${q}`}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold">{QUALITY_LABEL[q]}</span>
                    <span className="text-xs text-muted-foreground">about {inr(est.quickInr)} to {inr(est.deepInr)} a run</span>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id("score")} className="text-xs">Search score to reach</Label>
                    <select id={id("score")} className={sel} value={b.targetScore} onChange={(e) => setLevel(q, { targetScore: Number(e.target.value) as 70 | 80 | 90 })}>
                      {[70, 80, 90].map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id("rounds")} className="text-xs">AI improvement rounds</Label>
                    <select id={id("rounds")} className={sel} value={b.improveRounds} onChange={(e) => setLevel(q, { improveRounds: Number(e.target.value) })}>
                      {[0, 1, 2, 3].map((x) => <option key={x} value={x}>{x === 0 ? "0 (free fixes only)" : x}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id("picq")} className="text-xs">AI picture quality</Label>
                    <select id={id("picq")} className={sel} value={b.picQuality} onChange={(e) => setLevel(q, { picQuality: e.target.value as LevelBundle["picQuality"] })}>
                      <option value="fast">Fast and cheapest</option>
                      <option value="standard">Standard</option>
                      <option value="premium">Best looking (costs more)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id("maxai")} className="text-xs">Most AI pictures in a run</Label>
                    <select id={id("maxai")} className={sel} value={b.maxAiPictures} onChange={(e) => setLevel(q, { maxAiPictures: Number(e.target.value) })}>
                      {[0, 1, 2, 3, 4].map((x) => <option key={x} value={x}>{x === 0 ? "0 (website pictures only)" : x}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id("mode")} className="text-xs">Pictures the agent picks</Label>
                    <select id={id("mode")} className={sel} value={b.pictureMode} onChange={(e) => setLevel(q, { pictureMode: e.target.value as "attach" | "suggest" })}>
                      <option value="attach">Put in the blog, marked To review</option>
                      <option value="suggest">Only suggest them</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={id("links")} className="text-xs">Most links in one blog</Label>
                    <select id={id("links")} className={sel} value={b.linkMax} onChange={(e) => setLevel(q, { linkMax: Number(e.target.value) as 3 | 5 | 8 })}>
                      {[3, 5, 8].map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={id("auto")} className="text-xs">Make pictures when a blog is written</Label>
                    <Switch id={id("auto")} checked={b.autoPictures} onCheckedChange={(v) => setLevel(q, { autoPictures: v })} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={id("reviewer")} className="text-xs">AI reviewer must read every blog</Label>
                    <Switch id={id("reviewer")} checked={b.reviewer} onCheckedChange={(v) => setLevel(q, { reviewer: v })} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 rounded-lg border p-3" data-testid="adv-ai">
          <div className="text-sm font-medium">The AI</div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="adv-model" className="text-xs">AI model that writes, improves and researches</Label>
              <Input id="adv-model" value={draft.ai.model} onChange={(e) => setAi({ model: e.target.value.trim() })} spellCheck={false} autoComplete="off" />
              {!modelOk && <p className="text-xs text-destructive" role="alert">Write it as provider/model-name, for example {DEFAULT_MODEL}. It will not be saved like this.</p>}
              <p className="text-xs text-muted-foreground">
                The built-in model is {DEFAULT_MODEL}. If the AI service does not accept the model written here, the server uses the built-in one, so a blog is never blocked by a wrong name.
                {draft.ai.model !== DEFAULT_MODEL ? <> <button type="button" className="underline" onClick={() => setAi({ model: DEFAULT_MODEL })}>Use the built-in model</button></> : null}
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="adv-creativity" className="text-xs">How freely the writer words things</Label>
              <select id="adv-creativity" className={sel} value={draft.ai.creativity} onChange={(e) => setAi({ creativity: e.target.value as Creativity })}>
                <option value="low">Careful (stays close to the facts, plainer wording)</option>
                <option value="medium">Balanced (the built-in setting)</option>
                <option value="high">Lively (more varied wording, check facts more carefully)</option>
              </select>
              <p className="text-xs text-muted-foreground">Applies to writing a draft or a section. Improving and research always use careful settings.</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">These are applied on the server. A different model can cost more or less than the prices below assume; change the prices to match.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-lg border p-3">
            <div className="text-sm font-medium">Limits of the Spending card</div>
            <div className="space-y-1">
              <Label htmlFor="adv-maxcap" className="text-xs">Highest cap for one run (₹1 to ₹500)</Label>
              <Input id="adv-maxcap" type="number" min={1} max={500} value={draft.limits.maxRunCapInr} onChange={(e) => setLimit({ maxRunCapInr: n(e.target.value) })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="adv-maxruns" className="text-xs">Highest runs a day</Label>
              <select id="adv-maxruns" className={sel} value={draft.limits.maxDailyRuns} onChange={(e) => setLimit({ maxDailyRuns: Number(e.target.value) })}>
                {RUN_CHOICES.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="adv-month" className="text-xs">Monthly safety limit in rupees (empty for none)</Label>
              <Input id="adv-month" type="number" min={1} placeholder="No monthly limit" value={draft.limits.monthlyLimitInr ?? ""} onChange={(e) => setLimit({ monthlyLimitInr: e.target.value.trim() === "" ? null : n(e.target.value) })} />
            </div>
            <p className="text-xs text-muted-foreground">
              The server checks these before every AI call. The cap and runs a day apply to runs of the Blog Agent button; writing or improving by hand in the editor counts towards the monthly limit only.
            </p>
          </div>
          <div className="space-y-3 rounded-lg border p-3">
            <div className="text-sm font-medium">Prices used for the estimates</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="adv-fx" className="text-xs">Rupees for one US dollar</Label>
                <Input id="adv-fx" type="number" step="0.5" value={draft.rates.usdToInr} onChange={(e) => setRate({ usdToInr: n(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="adv-in" className="text-xs">Text read, $ per million tokens</Label>
                <Input id="adv-in" type="number" step="0.05" value={draft.rates.textInUsdPerMillion} onChange={(e) => setRate({ textInUsdPerMillion: n(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="adv-out" className="text-xs">Text written, $ per million tokens</Label>
                <Input id="adv-out" type="number" step="0.05" value={draft.rates.textOutUsdPerMillion} onChange={(e) => setRate({ textOutUsdPerMillion: n(e.target.value) })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="adv-img-fast" className="text-xs">AI picture, fast ($)</Label>
                <Input id="adv-img-fast" type="number" step="0.001" value={draft.rates.imageUsd.fast} onChange={(e) => setImage("fast", n(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="adv-img-std" className="text-xs">AI picture, standard ($)</Label>
                <Input id="adv-img-std" type="number" step="0.001" value={draft.rates.imageUsd.standard} onChange={(e) => setImage("standard", n(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="adv-img-prem" className="text-xs">AI picture, best looking ($)</Label>
                <Input id="adv-img-prem" type="number" step="0.001" value={draft.rates.imageUsd.premium} onChange={(e) => setImage("premium", n(e.target.value))} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Estimates only. The AI provider's own bill may differ.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={onSave} disabled={!dirty || busy || !modelOk} className="gap-2" data-testid="adv-save">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save advanced settings
          </Button>
          <Button type="button" variant="outline" disabled={busy || !dirty} onClick={() => setDraft(policy)}>Undo my changes</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setDraft(defaultPolicy())}>Back to the built-in values</Button>
          {dirty && <span className="text-xs text-muted-foreground">Not saved yet.</span>}
        </div>
      </CardContent>
    </Card>
  );
}
