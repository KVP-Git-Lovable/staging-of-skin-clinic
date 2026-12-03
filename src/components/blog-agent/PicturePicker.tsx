import { useRef, useState } from "react";
import { Globe, ImagePlus, Link2, Loader2, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { generatePicture, saveBlogPicture, type PicQuality } from "./picture-ai";
import { findPagePictures, type PagePicture } from "./page-pictures";
import { businessOf } from "./ai";
import type { AgentSettings, BlogPicture } from "./types";

/** "Change picture": choose a website picture, upload one, or paste a web address. */
export default function PicturePicker({
  open,
  onOpenChange,
  settings,
  brief,
  blogTitle,
  onPick,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  settings: AgentSettings;
  /** What this picture should show, from the Pictures card. */
  brief: string;
  blogTitle: string;
  onPick: (p: Pick<BlogPicture, "src" | "source"> & { alt?: string; brief?: string }) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBrief, setAiBrief] = useState("");
  const [quality, setQuality] = useState<PicQuality>(settings.picQuality);
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const [using, setUsing] = useState(false);
  const [aiError, setAiError] = useState("");
  const [pageUrl, setPageUrl] = useState("");
  const [finding, setFinding] = useState(false);
  const [pageError, setPageError] = useState("");
  const [found, setFound] = useState<PagePicture[] | null>(null);
  const showWebsite = settings.pictures !== "ai";
  const showAi = settings.pictures !== "web";

  const done = (p: Parameters<typeof onPick>[0]) => {
    onPick(p);
    onOpenChange(false);
    setLink("");
    setMade(null);
    setAiError("");
  };

  // Start each time with what this picture is meant to show.
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setAiBrief(brief);
      setQuality(settings.picQuality);
      setMade(null);
      setAiError("");
    }
  }

  const findOnPage = async () => {
    setFinding(true);
    setPageError("");
    setFound(null);
    try {
      const r = await findPagePictures(pageUrl.trim());
      setFound(r.pictures);
      if (!r.pictures.length) setPageError("No pictures were found on that page. Try another page of the website.");
    } catch (e) {
      setPageError(e instanceof Error ? e.message : "The page could not be read.");
    } finally {
      setFinding(false);
    }
  };

  const makeAi = async () => {
    setMaking(true);
    setAiError("");
    try {
      const r = await generatePicture(aiBrief.trim(), blogTitle, quality, businessOf(settings));
      setMade(r.image);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "The AI picture could not be made.");
    } finally {
      setMaking(false);
    }
  };

  const useAi = async () => {
    if (!made) return;
    setUsing(true);
    try {
      const { src } = await saveBlogPicture(made);
      done({ src, source: "ai", alt: aiBrief.trim().slice(0, 160), brief: aiBrief.trim() });
    } catch (e) {
      toast({ title: "Could not use that picture", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    } finally {
      setUsing(false);
    }
  };

  const upload = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      done({ src: (await saveBlogPicture(f)).src, source: "upload" });
    } catch (e) {
      toast({ title: "Could not use that picture", description: e instanceof Error ? e.message : "Please try another file.", variant: "destructive" });
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Choose a picture</DialogTitle>
          <DialogDescription>
            Pictures from your own website, a file from your computer, or a web address. Where pictures come from is set in Settings.
          </DialogDescription>
        </DialogHeader>

        {showAi && (
          <div className="space-y-3 rounded-md border p-3">
            <Label htmlFor="ba-aibrief" className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" /> Make an AI picture
            </Label>
            <Textarea id="ba-aibrief" rows={2} value={aiBrief} onChange={(e) => setAiBrief(e.target.value)} placeholder="What should it show? For example: soft morning light on a cream silk scarf" />
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="ba-aiq" className="text-xs">Quality</Label>
                <select id="ba-aiq" value={quality} onChange={(e) => setQuality(e.target.value as PicQuality)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                  <option value="fast">Fast and cheapest</option>
                  <option value="standard">Standard</option>
                  <option value="premium">Best looking</option>
                </select>
              </div>
              <Button type="button" size="sm" disabled={making || aiBrief.trim().length < 4} onClick={makeAi} className="gap-2">
                {making ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {made ? "Try again" : "Make picture"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Each picture uses AI credits (an estimate: about 0.02 to 0.08 credit). AI pictures work best for mood, light and settings. Show your real pieces with your website pictures.
            </p>
            {aiError && <p className="text-sm text-destructive">{aiError}</p>}
            {made && (
              <div className="space-y-2">
                <div className="aspect-video w-full rounded-md bg-muted bg-cover bg-center" style={{ backgroundImage: `url("${made}")` }} role="img" aria-label={aiBrief} />
                <Button type="button" size="sm" onClick={useAi} disabled={using} className="gap-2">
                  {using && <Loader2 className="h-4 w-4 animate-spin" />} Use this picture
                </Button>
              </div>
            )}
          </div>
        )}
        {showWebsite && (
          <div className="space-y-2 rounded-md border p-3">
            <Label htmlFor="ba-pageurl" className="flex items-center gap-2">
              <Globe className="h-4 w-4" /> Find pictures on a web page
            </Label>
            <div className="flex gap-2">
              <Input id="ba-pageurl" value={pageUrl} onChange={(e) => setPageUrl(e.target.value)} placeholder="Paste a page address, for example your website's collection page" onKeyDown={(e) => { if (e.key === "Enter" && pageUrl.trim() && !finding) findOnPage(); }} />
              <Button type="button" size="sm" disabled={finding || pageUrl.trim().length < 4} onClick={findOnPage} className="gap-2">
                {finding && <Loader2 className="h-4 w-4 animate-spin" />} Find pictures
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">The agent only looks at the page. It changes nothing on the website. Only use pictures you are allowed to use.</p>
            {pageError && <p className="text-sm text-destructive">{pageError}</p>}
            {found && found.length > 0 && (
              <div className="grid max-h-80 grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 md:grid-cols-4" data-testid="page-pictures">
                {found.map((p) => (
                  <button
                    key={p.src}
                    type="button"
                    onClick={() => done({ src: p.src, source: "link", alt: p.alt })}
                    className="overflow-hidden rounded-md border text-left transition hover:ring-2 hover:ring-primary"
                  >
                    <img src={p.src} alt={p.alt || "A picture found on the page"} loading="lazy" className="aspect-[4/3] w-full bg-muted object-cover" onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-md border p-3">
            <Label className="flex items-center gap-2">
              <Upload className="h-4 w-4" /> From your computer
            </Label>
            <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <Button type="button" variant="outline" size="sm" disabled={busy} className="gap-2" onClick={() => file.current?.click()}>
              <ImagePlus className="h-4 w-4" /> {busy ? "Preparing…" : "Choose a file"}
            </Button>
            <p className="text-xs text-muted-foreground">It is made smaller so it saves quickly with the blog.</p>
          </div>
          <div className="space-y-2 rounded-md border p-3">
            <Label htmlFor="ba-piclink" className="flex items-center gap-2">
              <Link2 className="h-4 w-4" /> From a web address
            </Label>
            <div className="flex gap-2">
              <Input id="ba-piclink" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
              <Button type="button" size="sm" disabled={!/^https:\/\/\S+$/i.test(link.trim())} onClick={() => done({ src: link.trim(), source: "link" })}>
                Use it
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Only use pictures you are allowed to use, for example free ones from Pexels.</p>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
