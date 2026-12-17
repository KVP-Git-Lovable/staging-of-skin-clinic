import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDate } from "./occasions";
import type { BlogAgentApi } from "./store";

type Filter = "all" | "Draft" | "In Review" | "Approved" | "Ready" | "Published" | "Existing";

/** Every blog in one page, with filters. Opened from the "Click here to view all blogs" link on Home. */
export default function AllBlogsView({ api, onBack, onOpen, onPreview }: { api: BlogAgentApi; onBack: () => void; onOpen: (id: string) => void; onPreview: (id: string) => void }) {
  const { blogs, settings } = api.state;
  const [filter, setFilter] = useState<Filter>("all");
  const list = blogs.filter((b) => filter === "all" || b.status === filter).slice().reverse();

  return (
    <div className="space-y-4" data-testid="all-blogs">
      <Button type="button" variant="ghost" size="sm" onClick={onBack} className="gap-1 px-0">
        <ArrowLeft className="h-4 w-4" /> Back to Home
      </Button>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <CardTitle className="text-base">All blogs ({list.length})</CardTitle>
          <div className="flex flex-wrap gap-1">
            {(["all", "Draft", "In Review", "Approved", "Ready", "Published", "Existing"] as Filter[]).map((f) => (
              <Button key={f} type="button" size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "Existing" ? "On website" : f === "Draft" ? "Drafts" : f}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="divide-y">
          {list.length === 0 && <p className="py-3 text-sm text-muted-foreground">No blogs here yet.</p>}
          {list.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <div className="font-medium">{b.title}</div>
                <div className="text-xs text-muted-foreground">
                  {settings.types.find((t) => t.id === b.type)?.name ?? b.type}
                  {b.date ? ` · planned ${fmtDate(b.date)}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={["Ready", "Approved", "Published"].includes(b.status) ? "default" : "secondary"}>{b.status === "Existing" ? "On website" : b.status}</Badge>
                {b.existing ? (
                  <span className="text-xs text-muted-foreground">Existing blog</span>
                ) : (
                  <>
                    <Button type="button" size="sm" variant="outline" onClick={() => onPreview(b.id)}>Preview</Button>
                    <Button type="button" size="sm" onClick={() => onOpen(b.id)}>Edit</Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" size="sm" variant="ghost">Delete</Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete this blog?</AlertDialogTitle>
                          <AlertDialogDescription>"{b.title || "Untitled"}" will be deleted for everyone. This cannot be undone.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep it</AlertDialogCancel>
                          <AlertDialogAction onClick={() => api.removeBlog(b.id)}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

    </div>
  );
}
