import { fixWithAi, reviewWithAi, writeWithAi } from "./ai";
import { insertRun, updateRun } from "./api";
import { blankBlog } from "./blogs";
import { inr, RATES, UsageMeter } from "./cost";
import { withReview } from "./gate";
import { improveBlog } from "./improve";
import { selectTopics, type Opportunity } from "./pick";
import { aiSkipNote, type AiSkip } from "./picture-plan";
import { MAX_AI_PICTURES, planPictures, websitePictures } from "./pictures";
import { aiKnowledgeSource, type ResearchSource } from "./research";
import { isLimitMessage, reviewerOn } from "./policy";
import { rulesFor } from "./rules";
import { safetyChecks, withDisclaimer } from "./safety";
import { readiness } from "./seo";
import type { BlogAgentApi } from "./store";
import { guessType } from "./topics";
import { daysAway, nextOccurrence, todayISO } from "./occasions";
import type { AgentRun, Blog } from "./types";

/** How many drafts one click writes. */
export const DRAFTS_PER_RUN = 2;
const TOPICS_TO_FIND = 8;

export interface RunOptions {
  /** Always returns the latest screen state and actions (they change while the run works). */
  getApi: () => BlogAgentApi;
  mode: "quick" | "deep";
  /** The most the run may spend, in rupees (an estimate). It stops starting paid steps once reached. */
  capInr: number;
  isStopped: () => boolean;
  onChange: (run: AgentRun) => void;
  source?: ResearchSource;
}

class Halt extends Error {}


/**
 * The Blog Agent button. It runs one step at a time (each a short server call), saves every draft as soon
 * as it is written, and never publishes anything. It uses AI only because a person pressed the button.
 */
export async function runBlogAgent(o: RunOptions): Promise<AgentRun> {
  const meter = new UsageMeter();
  const source = o.source ?? aiKnowledgeSource;
  const run: AgentRun = { id: crypto.randomUUID(), mode: o.mode, status: "running", steps: [], topics: [], draftIds: [], usage: meter.toUsage(), createdAt: new Date().toISOString() };
  // Every AI call of this run carries its id, so the server applies the run's cap and the runs-a-day limit.
  meter.runId = run.id;
  let logOk = !(await insertRun(run)).error;
  const sync = async () => {
    run.usage = meter.toUsage();
    o.onChange({ ...run, steps: [...run.steps], topics: [...run.topics], draftIds: [...run.draftIds] });
    if (logOk) logOk = !(await updateRun(run)).error;
  };
  const begin = async (label: string) => {
    if (o.isStopped()) throw new Halt("stopped");
    run.steps.push({ label, note: "", at: new Date().toISOString() });
    await sync();
  };
  const end = async (note: string) => {
    run.steps[run.steps.length - 1].note = note;
    await sync();
  };
  const overCap = () => meter.estimateInr >= o.capInr;
  const needBudget = (what: string) => {
    if (overCap()) throw new Halt(`The spending cap (${inr(o.capInr)}) was reached before ${what}.`);
  };

  const drafts: Blog[] = [];
  try {
    const first = o.getApi();
    const settings = first.state.settings;
    const profile = settings.profile;

    await begin("Reading the company profile");
    if (!profile?.name) throw new Error("Fill in the business profile first (Settings), so the agent knows the company.");
    await end(`${profile.name} · ${rulesFor(profile.kind).label}. The website was not read again.`);

    await begin("Collecting what the agent already knows");
    const existing = [...new Set(first.state.blogs.map((b) => b.title).filter(Boolean))];
    const today = todayISO();
    const soon = first.state.occasions.filter((x) => x.on && x.date).filter((x) => {
      const n = nextOccurrence(x, today);
      return !!n && daysAway(n.start, today) <= 120;
    });
    await end(`${existing.length} existing blog${existing.length === 1 ? "" : "s"} and ${soon.length} upcoming date${soon.length === 1 ? "" : "s"} in your calendar.`);

    await begin("Researching trends (estimated)");
    needBudget("researching");
    const opps: Opportunity[] = await source.find({ settings, existingTitles: existing, occasions: soon, today, count: TOPICS_TO_FIND }, meter);
    await end(`Found ${opps.length} possible topics. ${source.label}.`);

    await begin(`Scoring and choosing ${DRAFTS_PER_RUN}`);
    run.topics = selectTopics(opps, { blogs: first.state.blogs, profile, count: DRAFTS_PER_RUN, estimated: source.estimated });
    const chosen = run.topics.filter((t) => t.decision === "chosen");
    if (!chosen.length) throw new Error("No topic passed your rules this time. Please try again later.");
    await end(`Chose: ${chosen.map((c) => `"${c.title}"`).join(", ")}.`);

    for (let i = 0; i < chosen.length; i++) {
      const t = chosen[i];
      await begin(`Writing draft ${i + 1} of ${chosen.length}: ${t.title}`);
      needBudget("writing the next draft");
      const api = o.getApi();
      const typeId = t.type || guessType(t.title, api.state.settings.types) || api.state.settings.types[0]?.id || "guide";
      const blank = blankBlog(t.title, typeId);
      const d = await writeWithAi(blank, api.state.settings, meter);
      const blog: Blog = {
        ...blank,
        intro: d.intro,
        sections: d.sections,
        faq: d.faq,
        pictures: (d.pictures.length ? d.pictures : blank.pictures).map((p) => ({ ...p })),
        seo: { ...blank.seo, title: d.seo.title || blank.seo.title, description: d.seo.description || blank.seo.description },
        runId: run.id,
        research: { trend: t.trend, fit: t.fit, ease: t.ease, goal: t.goal, total: t.total, reasons: t.reasons, source: source.id, estimated: source.estimated },
      };
      api.addBlog(blog);
      drafts.push(blog);
      run.draftIds.push(blog.id);
      await end("Written and saved as a draft.");
    }

    await begin("Choosing pictures");
    const pool = await websitePictures(profile);
    const used = new Set<string>();
    let aiMade = 0;
    let webMade = 0;
    let needPhoto = 0;
    const aiSkipped: Partial<Record<AiSkip, number>> = {};
    let pictureInr = 0;
    let maxAi = MAX_AI_PICTURES;
    for (let i = 0; i < drafts.length; i++) {
      const api = o.getApi();
      const quality = api.state.settings.picQuality ?? "standard";
      pictureInr = Math.round((RATES.imageUsd[quality] ?? RATES.imageUsd.standard) * RATES.usdToInr * 100) / 100;
      maxAi = Math.max(0, Math.min(MAX_AI_PICTURES, api.state.settings.maxAiPictures ?? MAX_AI_PICTURES));
      const priceOfOne = pictureInr;
      const plan = await planPictures(drafts[i], {
        profile,
        pool,
        used,
        mode: o.mode,
        pictureMode: api.state.settings.pictureMode ?? "attach",
        quality,
        aiLeft: () => maxAi - aiMade,
        // An AI picture is made only if it still fits under the cap, so the cap is never passed by a picture.
        canAfford: () => meter.estimateInr + priceOfOne <= o.capInr,
        meter,
        onAi: () => {
          aiMade += 1;
        },
      });
      webMade += plan.website;
      needPhoto += plan.needPhoto;
      for (const [k, v] of Object.entries(plan.aiSkipped) as Array<[AiSkip, number]>) aiSkipped[k] = (aiSkipped[k] ?? 0) + v;
      drafts[i] = { ...drafts[i], pictures: plan.pictures };
      const pics = plan.pictures;
      api.updateBlog(drafts[i].id, (b) => ({ ...b, pictures: pics }));
      await sync();
    }
    await end(
      `${aiMade} made with AI${o.mode === "quick" ? " (Quick mode makes none)" : ""}, ${webMade} from your website, ${needPhoto} need a photo from you. All wait for your review.` +
        (o.mode === "deep" ? aiSkipNote(aiSkipped, { capInr: o.capInr, pictureInr, maxAiPictures: maxAi }) : ""),
    );

    await begin("Checking and improving");
    let skipped = false;
    let reviewed = 0;
    let reviewMissed = "";
    for (let i = 0; i < drafts.length; i++) {
      const api = o.getApi();
      const s = api.state.settings;
      let b = drafts[i];
      if (!overCap()) {
        const res = await improveBlog(b, s, (blog, failing) => fixWithAi(blog, s, failing, meter));
        b = res.blog;
      } else skipped = true;
      b = withDisclaimer(b, profile);
      const score = readiness(b, s).score;
      let checks = safetyChecks(b, profile);
      // The AI reviewer: a second reader compares the draft with the business facts (when the quality level asks for it).
      if (reviewerOn(s)) {
        if (overCap()) reviewMissed = "the spending cap was reached";
        else {
          try {
            checks = withReview(checks, await reviewWithAi(b, s, api.state.blogs.map((x) => x.title), meter));
            reviewed += 1;
          } catch (e) {
            if (e instanceof Error && isLimitMessage(e.message)) throw e;
            reviewMissed = e instanceof Error ? e.message : "it could not be reached";
          }
        }
      }
      b = { ...b, checks, seo: { ...b.seo, score, checkedAt: new Date().toISOString() } };
      drafts[i] = b;
      const final = b;
      api.updateBlog(b.id, (cur) => ({ ...cur, intro: final.intro, sections: final.sections, faq: final.faq, pictures: final.pictures, seo: final.seo, checks: final.checks }));
      await sync();
    }
    const reviewNote = !reviewerOn(o.getApi().state.settings) ? "" : reviewMissed ? ` The AI reviewer did not read ${drafts.length - reviewed || "a"} draft${drafts.length - reviewed === 1 ? "" : "s"} (${reviewMissed}); ask it from the draft's Publish step.` : ` The AI reviewer read ${reviewed} draft${reviewed === 1 ? "" : "s"}.`;
    await end((skipped ? "Safety checks done. Improving was skipped because the spending cap was reached." : "Search score checked and improved, safety checks done.") + reviewNote);

    await begin("Saving as drafts");
    let pendingSave = 0;
    for (const b of drafts) {
      const r = await o.getApi().saveBlogNow(b);
      if (!r.ok || r.pending) pendingSave += 1;
    }
    await end(pendingSave ? `${drafts.length - pendingSave} saved. ${pendingSave} kept on this computer until the connection or saving is fixed.` : "Saved in the shared database. Nothing was published.");
    run.status = "done";
  } catch (e) {
    if (e instanceof Halt) {
      run.status = "stopped";
      run.error = e.message === "stopped" ? undefined : e.message;
      if (run.steps.length && !run.steps[run.steps.length - 1].note) run.steps[run.steps.length - 1].note = "Stopped.";
    } else if (e instanceof Error && isLimitMessage(e.message)) {
      // The server refused the next paid step because a limit was reached: a stop, not a failure.
      run.status = "stopped";
      run.error = e.message;
      if (run.steps.length && !run.steps[run.steps.length - 1].note) run.steps[run.steps.length - 1].note = "Stopped at a spending limit.";
    } else {
      run.status = "failed";
      run.error = e instanceof Error ? e.message : "The run stopped because something went wrong.";
      if (run.steps.length && !run.steps[run.steps.length - 1].note) run.steps[run.steps.length - 1].note = "Did not finish.";
    }
  }
  run.finishedAt = new Date().toISOString();
  await sync();
  return { ...run };
}
