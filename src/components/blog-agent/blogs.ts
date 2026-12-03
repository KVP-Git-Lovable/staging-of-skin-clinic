import { slugify } from "./seo";
import type { Blog } from "./types";

// A neutral outline for a new blog. The AI writer replaces it with headings that fit the topic.
const OUTLINE = ["What it is", "Why it matters", "What to know before you decide", "Next steps"];

export function blankBlog(title: string, type: string): Blog {
  const heads = OUTLINE;
  const t = title.trim();
  return {
    id: crypto.randomUUID(),
    title: t,
    type,
    status: "Draft",
    createdAt: new Date().toISOString().slice(0, 10),
    intro: "",
    sections: heads.map((h) => ({ h, t: "" })),
    faq: [],
    pictures: [{ brief: "", alt: "" }],
    seo: { keyword: "", title: "", description: "", slug: slugify(t) },
    noLink: {},
  };
}
