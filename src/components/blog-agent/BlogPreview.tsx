import { Fragment, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import "./journal.css";
import { makeLinker, type LinkSegment } from "./links";
import { wordCount } from "./seo";
import type { AgentSettings, Blog, BlogPicture, BlogTheme } from "./types";

type Linker = (text: string) => LinkSegment[];
type Mode = "list" | "art";

/** Plain text with collection words turned into (non-navigating) links. */
function Linked({ text, link }: { text: string; link: Linker }) {
  return (
    <>
      {link(text).map((s, i) =>
        s.to ? (
          <a key={i} className="il" href="#" onClick={(e) => e.preventDefault()} title={`Opens ${s.label} on the website: ${s.to}`}>
            {s.text}
          </a>
        ) : (
          <Fragment key={i}>{s.text}</Fragment>
        ),
      )}
    </>
  );
}

/** A line with **bold** parts, each part linked in reading order. */
function Line({ text, link }: { text: string; link: Linker }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <b key={i}>
            <Linked text={p.slice(2, -2)} link={link} />
          </b>
        ) : (
          <Linked key={i} text={p} link={link} />
        ),
      )}
    </>
  );
}

/** Paragraphs, "- " check lists and "a | b | c" tables, the way the website shows them. */
function Rich({ text, link }: { text: string; link: Linker }) {
  const lines = text.split("\n");
  const out: JSX.Element[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) {
      i += 1;
      continue;
    }
    if (/^- /.test(l)) {
      const items: string[] = [];
      while (i < lines.length && /^- /.test(lines[i])) items.push(lines[i++].slice(2));
      out.push(
        <ul key={out.length}>
          {items.map((it, k) => (
            <li key={k}>
              <span>
                <Line text={it} link={link} />
              </span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    if (l.includes(" | ")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes(" | ")) rows.push(lines[i++].split(" | "));
      out.push(
        <div key={out.length} className="jtb">
          <table>
            <thead>
              <tr>
                {rows[0].map((c, k) => (
                  <th key={k}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((r, k) => (
                <tr key={k}>
                  {r.map((c, m) => (
                    <td key={m}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^- /.test(lines[i]) && !lines[i].includes(" | ")) para.push(lines[i++]);
    out.push(
      <p key={out.length}>
        {para.map((line, k) => (
          <Fragment key={k}>
            {k > 0 && " "}
            <Line text={line} link={link} />
          </Fragment>
        ))}
      </p>,
    );
  }
  return <>{out}</>;
}

/** A picture, or a clear empty slot that says where to add one. */
function Pic({ p, n, className }: { p?: BlogPicture; n: number; className: string }) {
  if (p?.src) {
    return (
      <div className={`im ${className}`} style={{ backgroundImage: `url("${p.src}")` }} role="img" aria-label={p.alt || p.brief || `Picture ${n}`}>
      </div>
    );
  }
  return (
    <div className={`im empty ${className}`} role="img" aria-label={p?.alt || p?.brief || `Picture ${n}`}>
      Picture {n}: {p?.brief || p?.alt || "not chosen yet"}. Choose it with "Change picture" in the Write step.
    </div>
  );
}

/** The website's colours and fonts as CSS variables. With no theme, the neutral defaults in journal.css apply. */
function themeVars(t?: BlogTheme): CSSProperties | undefined {
  if (!t) return undefined;
  const stack = (f: string | undefined, fallback: string) => (f ? `"${f}", ${fallback}` : undefined);
  const v: Record<string, string | undefined> = {
    "--j-bg": t.background, "--j-ink": t.ink, "--j-mute": t.muted, "--j-accent": t.accent, "--j-line": t.line, "--j-soft": t.soft,
    "--j-head": stack(t.headingFont, "Georgia, serif"), "--j-body": stack(t.bodyFont, "system-ui, sans-serif"),
  };
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x)) as CSSProperties;
}

/** Loads the website's own Google Fonts while the preview is open. */
function useThemeFonts(t?: BlogTheme) {
  useEffect(() => {
    const names = (t?.googleFonts ?? "").split(",").map((x) => x.trim()).filter((x) => /^[A-Za-z][A-Za-z0-9 -]{1,40}$/.test(x));
    if (!names.length) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${names.map((n) => `family=${encodeURIComponent(n).replace(/%20/g, "+")}:wght@400;500;600`).join("&")}&display=swap`;
    document.head.appendChild(link);
    return () => { link.remove(); };
  }, [t?.googleFonts]);
}

const Nav = ({ name, logo }: { name: string; logo?: string }) => (
  <div className="nav">
    {logo ? <img src={logo} alt={name} style={{ height: 28, maxWidth: 140, objectFit: "contain" }} /> : <b className="brand">{name.toUpperCase()}</b>}
    <span className="on">Blogs</span>
  </div>
);

export default function BlogPreview({
  blog,
  settings,
  allBlogs,
  open,
  onOpenChange,
}: {
  blog: Blog;
  settings: AgentSettings;
  allBlogs: Blog[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  useThemeFonts(open ? settings.profile?.theme : undefined);
  const [mode, setMode] = useState<Mode>("art");
  const [phone, setPhone] = useState(false);
  // One linker for the whole page, so first-mention and the most-links rule match the Check step.
  const link = useMemo(() => makeLinker(blog, settings), [blog, settings]);
  const introParas = blog.intro.split(/\n\s*\n/).filter((p) => p.trim());
  const mins = Math.max(1, Math.round(wordCount(blog) / 200));
  const pics = blog.pictures;
  const excerpt = (introParas[0] ?? "").slice(0, 170);
  const others = allBlogs.filter((b) => b.existing && b.id !== blog.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>How your website will look</DialogTitle>
          <DialogDescription>A preview only. Nothing is published to the website.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Preview options">
          <Button type="button" size="sm" className="rounded-full" variant={mode === "list" ? "default" : "outline"} aria-pressed={mode === "list"} onClick={() => setMode("list")}>
            Blog list
          </Button>
          <Button type="button" size="sm" className="rounded-full" variant={mode === "art" ? "default" : "outline"} aria-pressed={mode === "art"} onClick={() => setMode("art")}>
            Full blog
          </Button>
          <Button type="button" size="sm" className="rounded-full" variant={phone ? "default" : "outline"} aria-pressed={phone} onClick={() => setPhone((v) => !v)}>
            Phone width
          </Button>
        </div>

        <div className={`ba-jr${phone ? " phone" : ""}`} data-testid="blog-preview" style={themeVars(settings.profile?.theme)}>
          <Nav name={settings.profile?.brandWord || settings.profile?.name || "Your business"} logo={/^https:\/\//.test(settings.profile?.theme?.logo ?? "") ? settings.profile?.theme?.logo : undefined} />
          {mode === "list" ? (
            <>
              <section className="hero0">
                <span className="eb">The Journal</span>
                <h1>{settings.profile?.name ? `${settings.profile.name}: the journal` : "The journal"}</h1>
                <div className="hl" />
                {settings.profile?.summary && <p className="lede">{settings.profile.summary}</p>}
              </section>
              <section className="grid2">
                <div className="pc">
                  <span className="nw">New, on top once published</span>
                  <Pic p={pics[0]} n={1} className="" />
                  <p className="eb sm">{mins} min read</p>
                  <h2>{blog.title || "Untitled blog"}</h2>
                  <p className="ex">{excerpt}</p>
                  <span className="more">Read More &rarr;</span>
                </div>
                {others.map((b) => (
                  <div className="pc" key={b.id}>
                    <div className="im empty">On your website today</div>
                    <p className="eb sm">5 min read</p>
                    <h2>{b.title}</h2>
                    <p className="ex">{b.intro}</p>
                    <span className="more">Read More &rarr;</span>
                  </div>
                ))}
              </section>
              <p className="note0">Your live site lists the oldest first today. A one-time website change would show the newest first.</p>
            </>
          ) : (
            <>
              <section className="ar">
                <span className="eb">The Journal</span>
                <h1>{blog.title || "Untitled blog"}</h1>
                <p className="stl">A guide from {settings.profile?.name || "your business"}</p>
                <p className="by">By {settings.profile?.name || "your business"} &middot; {mins} min read</p>
                <div className="hl" />
                {pics[0] && <Pic p={pics[0]} n={1} className="hero" />}
                {introParas.length === 0 ? (
                  <p className="intro">The introduction is empty. Write it in the Write step.</p>
                ) : (
                  introParas.map((p, i) => (
                    <p className="intro" key={i}>
                      <Linked text={p} link={link} />
                    </p>
                  ))
                )}
              </section>
              {blog.sections.map((s, i) => (
                <section className="jsec" key={i}>
                  <span className="eb">{String(i + 1).padStart(2, "0")}</span>
                  <h2>{s.h || "Untitled section"}</h2>
                  {s.t.trim() ? <Rich text={s.t} link={link} /> : <p>This section is empty.</p>}
                  {pics[i + 1] && <Pic p={pics[i + 1]} n={i + 2} className="inline" />}
                </section>
              ))}
              {blog.faq.some((f) => f.q.trim()) && (
                <section className="jfaq">
                  <span className="eb">FAQ</span>
                  <h2>Questions we hear often</h2>
                  <dl>
                    {blog.faq
                      .filter((f) => f.q.trim())
                      .map((f, i) => (
                        <div key={i}>
                          <dt>{f.q}</dt>
                          <dd>{f.a}</dd>
                        </div>
                      ))}
                  </dl>
                </section>
              )}
              {(settings.profile?.address || settings.profile?.timings) && (
                <section className="band">
                  <h2>Come and visit us</h2>
                  <div className="vis">
                    {settings.profile?.address && (
                      <>
                        <b>Visit Us:</b> {settings.profile.address}
                        <br />
                      </>
                    )}
                    {settings.profile?.timings && (
                      <>
                        <b>Timings:</b> {settings.profile.timings}
                      </>
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
