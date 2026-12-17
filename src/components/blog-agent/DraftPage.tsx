import { useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BlogPreviewBody, type Mode } from "./BlogPreview";
import { picturesToReview } from "./pictures";
import type { BlogAgentApi } from "./store";
import { useThemeFonts } from "./use-theme-fonts";
import type { Blog } from "./types";

/**
 * Opens a draft as a page, the way a reader would see it once published (the website's own colours, fonts,
 * menu, layout and footer). Editing is one button away. Nothing is published from here.
 */
export default function DraftPage({ blog, api, onBack, onEdit }: { blog: Blog; api: BlogAgentApi; onBack: () => void; onEdit: () => void }) {
  const settings = api.state.settings;
  useThemeFonts(settings.profile?.theme);
  const [mode, setMode] = useState<Mode>("art");
  const [phone, setPhone] = useState(false);
  const toReview = picturesToReview(blog);

  return (
    <div className="space-y-3" data-testid="draft-page">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background/95 p-2 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" className="gap-1" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          <Badge variant="secondary">{blog.status}</Badge>
          <span className="text-xs text-muted-foreground">Preview only. Nothing is published to the website.</span>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preview options">
          <Button type="button" size="sm" className="rounded-full" variant={mode === "art" ? "default" : "outline"} aria-pressed={mode === "art"} onClick={() => setMode("art")}>
            Full blog
          </Button>
          <Button type="button" size="sm" className="rounded-full" variant={mode === "list" ? "default" : "outline"} aria-pressed={mode === "list"} onClick={() => setMode("list")}>
            Blog list
          </Button>
          <Button type="button" size="sm" className="rounded-full" variant={phone ? "default" : "outline"} aria-pressed={phone} onClick={() => setPhone((v) => !v)}>
            Phone width
          </Button>
          <Button type="button" size="sm" className="gap-2" onClick={onEdit}>
            <Pencil className="h-4 w-4" /> Edit this draft
          </Button>
        </div>
      </div>
      {toReview > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
          {toReview} picture{toReview > 1 ? "s" : ""} still need{toReview > 1 ? "" : "s"} your decision. Press <b>Edit this draft</b> to review {toReview > 1 ? "them" : "it"} before the blog can go for approval.
        </p>
      )}
      <div className="overflow-hidden rounded-lg border shadow-sm">
        <BlogPreviewBody blog={blog} settings={settings} allBlogs={api.state.blogs} mode={mode} phone={phone} reader />
      </div>
    </div>
  );
}
