import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, Copy, Loader2, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { invokeTemplates, TemplateRow } from "@/lib/comms/templatesApi";
import { toFriendlyBody } from "@/lib/comms/templateVariables";

const statusStyle: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-warning/10 text-warning",
  approved: "bg-success/10 text-success",
  rejected: "bg-destructive/10 text-destructive",
};

const placeholderIds = (body: string) => Array.from(new Set(Array.from(body.matchAll(/\{\{(\d+)\}\}/g)).map((m) => m[1])));
const TYPE_LABEL: Record<string, string> = { text: "twilio/text", media: "twilio/media", call_to_action: "twilio/call-to-action" };

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-3 last:border-b-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="text-sm font-medium">{children}</div>
    </div>
  );
}

export default function WhatsAppTemplateDetail() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [vars, setVars] = useState<Record<string, string>>({});

  const { data: template, isLoading } = useQuery({
    queryKey: ["comms-whatsapp-template", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("comms_whatsapp_templates").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as unknown as TemplateRow | null;
    },
  });

  const { data: sender } = useQuery({
    queryKey: ["comms-whatsapp-config-sender"],
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("comms-whatsapp-config");
      return (data as { sender_number?: string } | null)?.sender_number ?? null;
    },
  });

  const refresh = useMutation({
    mutationFn: () => invokeTemplates({ action: "refresh-status", template_id: id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["comms-whatsapp-template", id] }); toast.success("Status refreshed"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const send = useMutation({
    mutationFn: () => invokeTemplates<{ status?: string; errorCode?: string | null; reason?: string | null }>({ action: "send-test", template_id: id, to, variables: vars }),
    onSuccess: (r) => {
      setOpen(false);
      if (r.status === "failed" || r.status === "undelivered") {
        toast.error(`Not delivered to ${to.trim()}${r.errorCode ? ` (error ${r.errorCode})` : ""}. ${r.reason ?? ""}`.trim(), { duration: 15000 });
      } else if (r.status === "delivered" || r.status === "read") {
        toast.success(`Delivered to ${to.trim()}`);
      } else {
        toast.success(`Accepted by WhatsApp for ${to.trim()} (status: ${r.status ?? "queued"}). It may take a moment to arrive.`);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openDialog = () => {
    setVars({ ...((template?.variable_samples ?? {}) as Record<string, string>) });
    setOpen(true);
  };

  if (isLoading) return <Skeleton className="m-4 h-64" />;
  if (!template) {
    return (
      <div className="p-4">
        <Link to="/communications/whatsapp/templates" className="text-sm text-muted-foreground">← WhatsApp Templates</Link>
        <p className="mt-6 text-sm text-muted-foreground">This template could not be found.</p>
      </div>
    );
  }

  const needed = placeholderIds(template.body);
  const canSend = !!template.twilio_content_sid && template.status === "approved";
  const sendDisabled = send.isPending || !to.trim() || needed.some((n) => !(vars[n] ?? "").trim());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/communications/whatsapp/templates" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> WhatsApp Templates
          </Link>
          <h1 className="page-title">{template.name}</h1>
          <p className="page-subtitle">Template details</p>
        </div>
        <div className="flex gap-2">
          {template.twilio_content_sid && (
            <Button variant="outline" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
              <RefreshCw className={`mr-2 h-4 w-4 ${refresh.isPending ? "animate-spin" : ""}`} /> Refresh Status
            </Button>
          )}
          <Button onClick={openDialog} disabled={!canSend} title={canSend ? undefined : "Only approved templates can be sent"}>
            <Send className="mr-2 h-4 w-4" /> Send Test Message
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Template Info</CardTitle></CardHeader>
          <CardContent>
            <InfoRow label="Status"><Badge className={statusStyle[template.status] ?? ""}>{template.status}</Badge></InfoRow>
            <InfoRow label="Category"><Badge variant="outline" className="uppercase">{template.category}</Badge></InfoRow>
            <InfoRow label="Language">{template.language}</InfoRow>
            <InfoRow label="Content SID">
              {template.twilio_content_sid ? (
                <span className="flex items-center gap-2">
                  <code className="rounded bg-muted px-2 py-1 text-xs">{template.twilio_content_sid}</code>
                  <Button variant="ghost" size="icon" title="Copy" onClick={() => { navigator.clipboard?.writeText(template.twilio_content_sid!); toast.success("Copied"); }}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </span>
              ) : "Not on Twilio yet"}
            </InfoRow>
            <InfoRow label="Created">{format(new Date(template.created_at), "MMM d, yyyy HH:mm")}</InfoRow>
            <InfoRow label="Updated">{format(new Date(template.updated_at), "MMM d, yyyy HH:mm")}</InfoRow>
            {template.rejection_reason && <p className="mt-2 text-sm text-destructive">{template.rejection_reason}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Message Body</CardTitle></CardHeader>
          <CardContent>
            <div className="whitespace-pre-wrap rounded-md bg-muted p-4 text-sm">{toFriendlyBody(template.body, template.variable_map)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>API Content Definition</CardTitle></CardHeader>
        <CardContent>
          <InfoRow label="Template type"><Badge variant="outline">{TYPE_LABEL[template.content_type] ?? template.content_type}</Badge></InfoRow>
          <InfoRow label="Required variables">{needed.length ? needed.map((n) => `{{${n}}}`).join(", ") : "none"}</InfoRow>
          {template.media_url && <InfoRow label="Media URL"><span className="break-all text-xs">{template.media_url}</span></InfoRow>}
          {template.twilio_synced_at && (
            <p className="mt-2 text-xs text-muted-foreground">Last synced from API: {format(new Date(template.twilio_synced_at), "MMM d, yyyy HH:mm")}</p>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Test Message</DialogTitle>
            <DialogDescription>Sends this approved template to the number below. The message is delivered as a real WhatsApp message.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>From Number (E.164)</Label>
              <Input value={sender ?? ""} disabled />
              <p className="text-xs text-muted-foreground">This project's WhatsApp number. It cannot be changed here.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="test-to">To Number (E.164)</Label>
              <Input id="test-to" placeholder="+919876543210" value={to} onChange={(e) => setTo(e.target.value)} autoFocus />
            </div>
            {needed.map((n) => (
              <div key={n} className="space-y-1">
                <Label htmlFor={`var-${n}`}>Value for {`{{${n}}}`}</Label>
                <Input id={`var-${n}`} value={vars[n] ?? ""} onChange={(e) => setVars((v) => ({ ...v, [n]: e.target.value }))} />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => send.mutate()} disabled={sendDisabled}>
              {send.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />} Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
