import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "./fn-error";
import type { AiPatch, FailingCheck } from "./improve";
import { wordCount } from "./seo";
import type { AgentSettings, Blog } from "./types";

export interface AiDraft {
  intro: string;
  sections: Array<{ h: string; t: string }>;
  faq: Array<{ q: string; a: string }>;
  seo: { title: string; description: string };
  pictures: Array<{ brief: string; alt: string }>;
}

/** The business details the AI may use, from the business profile in Settings. */
export const businessOf = (s: AgentSettings) => {
  const p = s.profile;
  return p ? { name: p.name, summary: p.summary, audience: p.audience, tone: p.tone, facts: p.facts, address: p.address, timings: p.timings, format: p.format } : undefined;
};

/** Asks the new blog-agent-write function for a draft. It saves nothing by itself. */
export async function writeWithAi(b: Blog, s: AgentSettings): Promise<AiDraft> {
  const { data, error } = await supabase.functions.invoke("blog-agent-write", {
    body: {
      title: b.title,
      business: businessOf(s),
      type: b.type,
      keyword: b.seo.keyword,
      style: s.style,
      language: s.language,
      useWords: s.useWords,
      avoidWords: s.avoidWords,
      headings: b.sections.map((x) => x.h).filter(Boolean),
    },
  });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-write", "The AI writer could not be reached."));
  if (data?.error) throw new Error(data.error);
  if (!data?.draft) throw new Error("The AI writer sent no draft.");
  return data.draft as AiDraft;
}

/** Writes one section (heading optional) with the same function, in "section" mode. Saves nothing. */
export async function writeSectionWithAi(b: Blog, s: AgentSettings, heading: string): Promise<{ h: string; t: string; picture?: { brief: string; alt: string } }> {
  const { data, error } = await supabase.functions.invoke("blog-agent-write", {
    body: {
      mode: "section",
      title: b.title,
      business: businessOf(s),
      type: b.type,
      keyword: b.seo.keyword,
      style: s.style,
      language: s.language,
      useWords: s.useWords,
      avoidWords: s.avoidWords,
      heading,
      intro: b.intro,
      headings: b.sections.map((x) => x.h).filter(Boolean),
    },
  });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-write", "The AI writer could not be reached."));
  if (data?.error) throw new Error(data.error);
  if (!data?.section) throw new Error("The AI writer sent no section. If you just updated the app, the blog-agent-write function may need to be deployed again.");
  return data.section as { h: string; t: string; picture?: { brief: string; alt: string } };
}

/** Asks the new blog-agent-fix function for small edits that fix the failing checks. */
export async function fixWithAi(b: Blog, s: AgentSettings, failing: FailingCheck[]): Promise<AiPatch> {
  const { data, error } = await supabase.functions.invoke("blog-agent-fix", {
    body: {
      title: b.title,
      business: businessOf(s),
      type: b.type,
      keyword: b.seo.keyword,
      style: s.style,
      language: s.language,
      avoidWords: s.avoidWords,
      seo: b.seo,
      intro: b.intro,
      sections: b.sections,
      faq: b.faq,
      pictures: b.pictures.map((p) => ({ brief: p.brief, alt: p.alt })),
      words: wordCount(b),
      failing,
    },
  });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-fix", "The AI fixer could not be reached."));
  if (data?.error) throw new Error(data.error);
  if (!data?.patch) throw new Error("The AI fixer sent no suggestions.");
  return data.patch as AiPatch;
}
