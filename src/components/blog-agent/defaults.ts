import type { AgentSettings, Blog, BusinessProfile, Occasion, TopicType } from "./types";

// Nothing about a particular business is built in. Topic types, dates, words, facts and
// pictures all come from the business profile (Settings), which a person fills in, learns
// from the website, or starts from a template.
export const defaultTypes = (): TopicType[] => [];

export const defaultSettings = (): AgentSettings => ({
  style: "Warm and clear",
  language: "English",
  approver: "writer",
  pictures: "both",
  targetScore: 80,
  autoPictures: true,
  picQuality: "standard",
  phrases: "",
  useWords: "",
  avoidWords: "",
  links: { on: true, max: 5 },
  types: defaultTypes(),
  pictureMode: "attach",
  dailyRuns: 5,
  runCapInr: 5,
});

export const defaultOccasions = (): Occasion[] => [];

/** Blogs already live on the website, from the business profile. Read-only; never sent anywhere. */
export const existingWebsiteBlogs = (profile?: BusinessProfile): Blog[] =>
  (profile?.knownBlogs ?? []).map(({ title, excerpt }, i) => ({
    id: `existing-${i + 1}`,
    title,
    type: "",
    status: "Existing" as const,
    createdAt: "2026-01-01",
    intro: excerpt,
    sections: [],
    faq: [],
    pictures: [],
    seo: { keyword: "", title: "", description: "", slug: "" },
    noLink: {},
    existing: true,
  }));
