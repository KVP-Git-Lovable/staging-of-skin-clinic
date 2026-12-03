import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { BlogAgentApi } from "./store";
import BusinessProfileCard from "./BusinessProfileCard";
import TopicTypesCard from "./TopicTypesCard";

const sel = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

export default function SettingsView({ api }: { api: BlogAgentApi }) {
  const s = api.state.settings;
  const up = api.updateSettings;

  return (
    <div className="space-y-6">
      <BusinessProfileCard api={api} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Basics</CardTitle>
          <CardDescription>The few choices that matter most.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="ba-style">Writing style</Label>
            <select id="ba-style" className={sel} value={s.style} onChange={(e) => up({ style: e.target.value })}>
              {["Warm and elegant", "Simple and expert", "Friendly"].map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ba-lang">Language</Label>
            <select id="ba-lang" className={sel} value={s.language} onChange={(e) => up({ language: e.target.value })}>
              {["English", "Kannada", "Hindi"].map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ba-appr">Who approves a blog</Label>
            <select id="ba-appr" className={sel} value={s.approver} onChange={(e) => up({ approver: e.target.value as "writer" | "manager" })}>
              <option value="writer">The writer</option>
              <option value="manager">A manager first</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ba-pics">Where pictures come from</Label>
            <select id="ba-pics" className={sel} value={s.pictures} onChange={(e) => up({ pictures: e.target.value as "both" | "web" | "ai" })}>
              <option value="both">AI and website</option>
              <option value="ai">AI pictures only</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ba-target">Search score to aim for</Label>
            <select id="ba-target" className={sel} value={s.targetScore} onChange={(e) => up({ targetScore: Number(e.target.value) })}>
              {[70, 80, 90].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          {s.pictures !== "web" && (
            <>
              <div className="space-y-1">
                <Label htmlFor="ba-picq">AI picture quality</Label>
                <select id="ba-picq" className={sel} value={s.picQuality} onChange={(e) => up({ picQuality: e.target.value as "fast" | "standard" | "premium" })}>
                  <option value="fast">Fast and cheapest</option>
                  <option value="standard">Standard</option>
                  <option value="premium">Best looking (costs more)</option>
                </select>
              </div>
            </>
          )}
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <div className="text-sm font-medium">Make the pictures when a blog is written</div>
              <div className="text-xs text-muted-foreground">
                When the AI writes a draft or a section, it also chooses or makes the pictures. You can change any picture afterwards. AI pictures use AI credits.
              </div>
            </div>
            <Switch checked={s.autoPictures} onCheckedChange={(v) => up({ autoPictures: v })} aria-label="Make the pictures when a blog is written" />
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <div className="text-sm font-medium">Let the agent publish by itself</div>
              <div className="text-xs text-muted-foreground">Not available. Publishing to the website is not connected yet.</div>
            </div>
            <Switch checked={false} disabled aria-label="Let the agent publish by itself" />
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
              <div className="text-xs text-muted-foreground">Words from your link list (Business profile) link to your pages. First mention only.</div>
            </div>
            <Switch checked={s.links.on} onCheckedChange={(v) => up({ links: { ...s.links, on: v } })} aria-label="Link page names automatically" />
          </div>
          {s.links.on && (
            <div className="space-y-1 md:max-w-xs">
              <Label htmlFor="ba-max">Most links in one blog</Label>
              <select id="ba-max" className={sel} value={s.links.max} onChange={(e) => up({ links: { ...s.links, max: Number(e.target.value) } })}>
                {[3, 5, 8].map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          )}
        </CardContent>
      </Card>
      <TopicTypesCard api={api} />
    </div>
  );
}
