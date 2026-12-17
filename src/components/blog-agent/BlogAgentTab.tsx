import { useState } from "react";
import { Bot, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AllBlogsView from "./AllBlogsView";
import BlogEditor from "./BlogEditor";
import DraftPage from "./DraftPage";
import HowItWorks from "./HowItWorks";
import { useAgentRun } from "./use-agent-run";
import { usePolicy } from "./use-policy";
import CalendarView from "./CalendarView";
import HomeView from "./HomeView";
import RunsView from "./RunsView";
import SettingsView from "./SettingsView";
import { ConflictDialog, OfflineBanner, SaveIndicator } from "./SyncBar";
import { useBlogAgentState } from "./store";
import type { Blog } from "./types";

/** Saves the drafts as a file, so a copy exists outside the browser. */
function downloadBackup(blogs: Blog[]) {
  const blob = new Blob([JSON.stringify({ savedAt: new Date().toISOString(), blogs }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `blog-agent-drafts-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/**
 * The Blog Agent (Communications Center > Blog Agent).
 * Write, check and keep blogs here. It does not publish to the website,
 * and it changes nothing else in the app.
 */
export default function BlogAgentTab() {
  const api = useBlogAgentState();
  const policyApi = usePolicy();
  const agent = useAgentRun(api, policyApi.policy, policyApi.refreshMonth);
  const [openId, setOpenId] = useState<string | null>(null);
  // How a blog is opened: as a page that looks like the published blog, or in the editor.
  const [view, setView] = useState<"preview" | "edit">("edit");
  const [allBlogs, setAllBlogs] = useState(false);
  const editBlog = (id: string) => {
    setView("edit");
    setOpenId(id);
  };
  const previewBlog = (id: string) => {
    setView("preview");
    setOpenId(id);
  };
  const open = openId ? api.state.blogs.find((b) => b.id === openId) : undefined;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <HowItWorks />
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Bot className="h-6 w-6 text-primary" />
          Blog Agent
        </h1>
        <p className="text-sm text-muted-foreground">Write, check and prepare blogs for your website. Not connected to the website yet.</p>
      </div>

      {api.mode === "loading" && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading your blogs…
        </div>
      )}
      {api.mode === "error" && (
        <div className="space-y-2 rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm" role="alert">
          <div className="font-medium text-destructive">Your blogs could not be loaded.</div>
          <p>The shared database did not answer (a network problem, most likely). Your blogs are not lost. Nothing was changed, and nothing new is saved until it loads.</p>
          <Button type="button" size="sm" onClick={api.retry}>Try again</Button>
        </div>
      )}
      {api.mode === "local" && (
        <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          <div className="font-medium">
            Your blogs are saved only in this browser. Other computers and other people will not see them, and they can be lost if this browser's data is cleared.
          </div>
          <p>
            {api.reason === "no-permission"
              ? "Why: your login does not have permission for the shared storage. Ask an admin to give your role the Communications Center permission."
              : "Why: the shared storage is not set up yet. In Lovable, apply the two Blog Agent database steps (the blog tables and the pictures storage)."}{" "}
            Once that is done, reload this page. A button will then offer to move the drafts saved in this browser into the shared database.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={api.retry}>Check again</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => downloadBackup(api.state.blogs.filter((b) => !b.existing))}>
              Download a backup of my drafts
            </Button>
          </div>
        </div>
      )}
      {api.mode === "shared" && (
        <div className="space-y-2">
          <OfflineBanner api={api} />
          <SaveIndicator api={api} />
          <ConflictDialog api={api} />
        </div>
      )}

      {api.mode !== "loading" && api.mode !== "error" && (open && view === "preview" ? (
        <DraftPage key={open.id} blog={open} api={api} onBack={() => setOpenId(null)} onEdit={() => setView("edit")} />
      ) : open ? (
        <BlogEditor
          key={open.id}
          blog={open}
          api={api}
          onBack={() => {
            setOpenId(null);
            setAllBlogs(false);
          }}
        />
      ) : allBlogs ? (
        <AllBlogsView api={api} onBack={() => setAllBlogs(false)} onOpen={editBlog} onPreview={previewBlog} />
      ) : (
        <Tabs defaultValue="home">
          <TabsList>
            <TabsTrigger value="home">Home</TabsTrigger>
            <TabsTrigger value="calendar">Calendar</TabsTrigger>
            <TabsTrigger value="runs">Runs</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <TabsContent value="home" className="mt-4">
            <HomeView api={api} agent={agent} onOpen={editBlog} onPreview={previewBlog} onShowAll={() => setAllBlogs(true)} />
          </TabsContent>
          <TabsContent value="calendar" className="mt-4">
            <CalendarView api={api} onOpenBlog={editBlog} />
          </TabsContent>
          <TabsContent value="runs" className="mt-4">
            <RunsView api={api} onPreview={previewBlog} />
          </TabsContent>
          <TabsContent value="settings" className="mt-4">
            <SettingsView api={api} policyApi={policyApi} />
          </TabsContent>
        </Tabs>
      ))}
    </div>
  );
}
