// Blog Agent: shared types. Everything in src/components/blog-agent is new and
// self-contained; it does not import from or change any existing feature.

export type BlogStatus = "Draft" | "In Review" | "Approved" | "Ready" | "Published" | "Existing";

export interface BlogSection {
  h: string;
  t: string;
}

export interface BlogFaq {
  q: string;
  a: string;
}

export interface BlogPicture {
  /** What the picture should show. */
  brief: string;
  /** Description for screen readers; the SEO check needs it. */
  alt: string;
  /** The chosen picture: a website picture path, an uploaded picture (data address) or a web address. */
  src?: string;
  source?: "website" | "upload" | "link" | "ai";
}

export interface Blog {
  id: string;
  title: string;
  /** Topic type id, e.g. "trust". */
  type: string;
  status: BlogStatus;
  createdAt: string;
  /** Planned publish date (yyyy-mm-dd), optional. */
  date?: string;
  intro: string;
  sections: BlogSection[];
  faq: BlogFaq[];
  pictures: BlogPicture[];
  seo: {
    keyword: string;
    title: string;
    description: string;
    slug: string;
    /** The search score when the blog was last checked, and when. */
    score?: number;
    checkedAt?: string;
  };
  /** Link targets the writer removed for this blog. */
  noLink: Record<string, boolean>;
  /** True for blogs that already exist on the website (read-only here). */
  existing?: boolean;
  /** Version of the shared copy this one is based on. Empty until the blog reaches the cloud. */
  version?: number;
  approvedAt?: string;
  /** Recorded by hand for now: the website is not connected. */
  publishedAt?: string;
  publishedUrl?: string;
}

export interface TopicType {
  id: string;
  name: string;
  on: boolean;
  custom?: boolean;
}

export interface Occasion {
  id: string;
  name: string;
  /** First day (yyyy-mm-dd). Empty when the date is not known yet. */
  date: string;
  /** Last day for seasons (yyyy-mm-dd), empty for single days. */
  until: string;
  yearly: boolean;
  /** Days before the date to start writing. */
  lead: number;
  on: boolean;
  /** "Confirmed" or "Please check". */
  conf: "Confirmed" | "Please check";
  region: string;
  fit: string;
  custom?: boolean;
  /** Version of the shared copy this one is based on. */
  version?: number;
}

export interface AgentSettings {
  style: string;
  language: string;
  approver: "writer" | "manager";
  pictures: "both" | "web" | "ai";
  targetScore: number;
  /** Quality of AI pictures: quicker and cheaper, or better looking. */
  picQuality: "fast" | "standard" | "premium";
  /** Make the pictures automatically whenever a draft or a section is written. */
  autoPictures: boolean;
  phrases: string;
  useWords: string;
  avoidWords: string;
  links: { on: boolean; max: number };
  types: TopicType[];
  /** The business this agent writes for. Nothing about a business is built into the code. */
  profile?: BusinessProfile;
  /** Topic ideas the AI suggested, by topic type id ("_any" for no type). Shared by everyone. */
  ideas?: Record<string, string[]>;
}

export interface BlogTheme {
  background: string;
  ink: string;
  muted: string;
  accent: string;
  line: string;
  soft: string;
  headingFont?: string;
  bodyFont?: string;
  logo?: string;
  /** Font names (comma separated) to load from Google Fonts. */
  googleFonts?: string;
}

/** How the website lays out a blog page. Read from the website; every choice is one of a fixed set. */
export interface BlogLayout {
  /** Words of the thin strip above the menu (timings, phone), or empty for none. */
  topStrip: string;
  nav: "left" | "centre";
  navTone: "page" | "dark" | "brand";
  menu: string[];
  hero: "plain" | "banner" | "picture-first";
  align: "centre" | "left";
  /** The small word above the title, for example "Journal". */
  label: string;
  width: "narrow" | "medium" | "wide";
  caps: boolean;
  numbers: boolean;
  corners: "square" | "soft" | "round";
  progress: boolean;
  related: boolean;
  cta: { title: string; button: string } | null;
  footer: "none" | "light" | "dark";
  byline: boolean;
}

/** How the website's own blogs are written, counted from real blogs. */
export interface BlogFormat {
  words: number;
  sections: number;
  faq: number;
  intro: number;
  table: boolean;
  list: boolean;
  notes: string;
}

export interface BusinessProfile {
  url: string;
  name: string;
  summary: string;
  audience: string;
  tone: string;
  /** Facts the writer may use and must not go beyond (what it sells, services, policies). */
  facts?: string;
  address?: string;
  timings?: string;
  /** Idea titles shown before, so the same ones are not offered again. */
  seen?: string[];
  /** Words in a blog that link to pages of the website. */
  links?: Array<{ term: string; to: string; label: string }>;
  /** Blogs already live on the website, so ideas never repeat them. */
  knownBlogs?: Array<{ title: string; excerpt: string }>;
  /** The business name as it should be written in a blog (for example "Trayi"). */
  brandWord?: string;
  /** The look of the website, used by the preview. Read from the website, editable. */
  theme?: BlogTheme;
  /** How the website lays out a blog page, used by the preview. */
  layout?: BlogLayout;
  /** How the website's blogs are written, followed by the AI writer. */
  format?: BlogFormat;
  /** Words in capital letters that are fine (such as HUID or IGI). */
  allowedCaps?: string[];
  /** Wrong ways of writing it that the checks should fix. */
  brandSpellings?: string[];
}

export interface AgentState {
  blogs: Blog[];
  occasions: Occasion[];
  settings: AgentSettings;
}
