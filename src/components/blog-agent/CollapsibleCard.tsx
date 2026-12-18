import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import SectionSaveBar, { saveStatus } from "./SectionSaveBar";
import type { BlogAgentApi } from "./store";

/**
 * A Settings section that starts closed. The triangle opens and closes it. When `api` is given, a
 * Save button and the save status sit at the bottom of the section, and a small chip shows in the
 * header while something is not saved, so nothing is hidden when the section is closed.
 */
export default function CollapsibleCard({
  testId, title, icon, description, api, chip, actions, contentClassName = "space-y-4", children,
}: {
  testId: string;
  title: string;
  icon?: ReactNode;
  description?: ReactNode;
  /** Shows the Save button and status, and the header chip while saving. */
  api?: BlogAgentApi;
  /** A header chip of your own (for a card that has its own Save button). */
  chip?: string | null;
  /** Buttons shown beside the title even when closed. */
  actions?: ReactNode;
  contentClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pending = api ? saveStatus(api.sync).chip : null;
  const badge = chip ?? pending;
  return (
    <Card data-testid={testId}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="min-w-0 flex-1">
            <CollapsibleTrigger
              className="group flex w-full items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`${open ? "Close" : "Open"} ${title}`}
              data-testid={`${testId}-toggle`}
            >
              <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
              <span className="flex items-center gap-2 text-base font-semibold leading-none tracking-tight">
                {icon} {title}
              </span>
              {badge && <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900" data-testid={`${testId}-chip`}>{badge}</span>}
            </CollapsibleTrigger>
            {description && <CardDescription className="mt-1.5 pl-6">{description}</CardDescription>}
          </div>
          {actions}
        </CardHeader>
        <CollapsibleContent>
          <CardContent className={contentClassName}>
            {children}
            {api && <div className="col-span-full"><SectionSaveBar sync={api.sync} /></div>}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
