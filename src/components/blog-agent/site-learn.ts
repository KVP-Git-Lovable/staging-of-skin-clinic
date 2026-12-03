import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "./fn-error";
import type { BlogFormat, BlogLayout, BlogTheme } from "./types";

export interface SiteTypeIdea {
  name: string;
  why: string;
}
export interface SiteIdea {
  title: string;
  type: string;
}
export interface SiteResult {
  profile: { summary: string; audience: string; tone: string; facts: string; address: string; timings: string };
  types: SiteTypeIdea[];
  ideas: SiteIdea[];
  links: Array<{ term: string; to: string; label: string }>;
  occasions: Array<{ name: string; date: string; fit: string }>;
  knownBlogs: Array<{ title: string; excerpt: string }>;
  theme?: BlogTheme | null;
  layout?: BlogLayout | null;
  format?: BlogFormat | null;
  pages: string[];
}

/** Asks the blog-agent-site-analyze function to study a website. It only reads public pages. */
export async function analyseWebsite(input: { url: string; name: string; existingTitles: string[]; currentTypes: string[] }): Promise<SiteResult> {
  const { data, error } = await supabase.functions.invoke("blog-agent-site-analyze", { body: input });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-site-analyze", "The website reader could not be reached."));
  if (data?.error) throw new Error(data.error);
  return data as SiteResult;
}

/** Asks for up to 8 blog ideas for one topic type. It reads no website. */
export async function suggestIdeas(input: { type: string; name: string; summary: string; audience: string; existingTitles: string[] }): Promise<string[]> {
  const { data, error } = await supabase.functions.invoke("blog-agent-site-analyze", { body: { ...input, mode: "ideas" } });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-site-analyze", "Ideas could not be made."));
  if (data?.error) throw new Error(data.error);
  return (data?.ideas ?? []) as string[];
}

/** Asks for more topic types that suit the business. It reads no website. */
export async function suggestTopics(input: { name: string; summary: string; audience: string; existingTypes: string[] }): Promise<SiteTypeIdea[]> {
  const { data, error } = await supabase.functions.invoke("blog-agent-site-analyze", { body: { ...input, mode: "topics" } });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-site-analyze", "Topics could not be made."));
  if (data?.error) throw new Error(data.error);
  return (data?.types ?? []) as SiteTypeIdea[];
}
