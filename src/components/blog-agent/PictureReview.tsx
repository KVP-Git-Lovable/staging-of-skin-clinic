import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import type { BlogAgentApi } from "./store";
import type { Blog, BlogPicture } from "./types";

const where = (b: Blog, i: number) => (i === 0 ? "Top of the blog" : b.sections[i - 1]?.h ? `Under: ${b.sections[i - 1].h}` : `Picture ${i + 1}`);

/**
 * The pictures the Blog Agent button picked, each waiting for a person: keep it (or add it to the blog),
 * choose another, or remove it. A blog cannot go on to approval until every one is decided.
 */
export default function PictureReview({ blog, api, onChoose }: { blog: Blog; api: BlogAgentApi; onChoose: (i: number) => void }) {
  const items = blog.pictures.map((p, i) => ({ p, i })).filter(({ p }) => p.review);
  if (!items.length) return null;
  const waiting = items.filter(({ p }) => p.review === "review").length;
  const edit = (i: number, patch: (p: BlogPicture) => BlogPicture) => api.updateBlog(blog.id, (b) => ({ ...b, pictures: b.pictures.map((x, j) => (j === i ? patch(x) : x)) }));
  const keep = (i: number, p: BlogPicture) => {
    if (!p.src && !p.suggest) {
      toast({ title: "Choose a picture first", description: "This slot has no picture yet. Use Choose another, or Remove it.", variant: "destructive" });
      return;
    }
    edit(i, (x) => ({ ...x, src: x.src || x.suggest?.src, source: x.src ? x.source : x.suggest?.source, suggest: undefined, review: "kept" }));
  };
  return (
    <Card data-testid="picture-review">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          Pictures from the Blog Agent <Badge variant={waiting ? "outline" : "secondary"}>{waiting ? `${waiting} to review` : "All reviewed"}</Badge>
        </CardTitle>
        <CardDescription>
          The agent used your own website pictures first and made AI pictures only for general scenes. Product pictures are never made by AI. Decide each one before the blog goes for approval.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {items.map(({ p, i }) => {
          const shown = p.src || p.suggest?.src;
          const source = p.src ? p.source : p.suggest?.source;
          return (
            <div key={i} className="grid gap-3 rounded-md border p-3 sm:grid-cols-[180px_1fr]" data-testid={`review-${i}`}>
              <div
                className="flex aspect-[16/9] items-center justify-center rounded bg-muted bg-cover bg-center text-center text-xs text-muted-foreground"
                style={shown ? { backgroundImage: `url("${shown}")` } : undefined}
                role="img"
                aria-label={p.alt || p.brief}
              >
                {!shown && "Needs a photo from you"}
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <b>{where(blog, i)}</b>
                  <Badge variant="outline">{source === "website" ? "From your website" : source === "ai" ? "AI picture" : source === "upload" ? "Uploaded" : "No picture yet"}</Badge>
                  <Badge variant={p.review === "review" ? "outline" : "secondary"}>{p.review === "kept" ? "Kept" : p.review === "removed" ? "Removed" : p.suggest ? "Suggested" : "To review"}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">Brief: {p.brief || "(none)"}</div>
                {p.review !== "removed" && (
                  <div className="flex flex-wrap gap-2">
                    {p.review === "review" && (
                      <Button type="button" size="sm" onClick={() => keep(i, p)}>{p.suggest ? "Add to blog" : "Keep"}</Button>
                    )}
                    <Button type="button" size="sm" variant="outline" onClick={() => onChoose(i)}>Choose another</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => edit(i, (x) => ({ ...x, src: undefined, source: undefined, suggest: undefined, review: "removed" }))}>Remove</Button>
                  </div>
                )}
                {p.review === "removed" && (
                  <Button type="button" size="sm" variant="outline" onClick={() => edit(i, (x) => ({ ...x, review: "review" }))}>Undo remove</Button>
                )}
              </div>
            </div>
          );
        })}
        <p className="text-xs text-muted-foreground">Check each description for screen readers in the picture list below.</p>
      </CardContent>
    </Card>
  );
}
