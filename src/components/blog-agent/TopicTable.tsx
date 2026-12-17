import { Badge } from "@/components/ui/badge";
import { barColour } from "./pick";
import type { TopicScore } from "./types";

const Score = ({ n, why, label }: { n: number; why: string; label: string }) => (
  <div title={why} aria-label={`${label} ${n} out of 100. ${why}`} className="min-w-[64px]">
    <div className="h-2 rounded-full border bg-muted" aria-hidden>
      <div className={`h-full rounded-full ${barColour(n)}`} style={{ width: `${n}%` }} />
    </div>
    <div className="text-xs text-muted-foreground">{n}</div>
  </div>
);

/** Every topic the agent looked at, its four scores, and why it was chosen or not. */
export default function TopicTable({ topics }: { topics: TopicScore[] }) {
  if (!topics.length) return null;
  const estimated = topics.some((t) => t.estimated);
  return (
    <div className="space-y-2" data-testid="topic-table">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2 pr-3">Topic</th>
              <th className="px-2">Trend</th>
              <th className="px-2">Fit</th>
              <th className="px-2">Ease</th>
              <th className="px-2">Goal</th>
              <th className="px-2">Score</th>
              <th className="pl-2">Decision</th>
            </tr>
          </thead>
          <tbody>
            {topics.map((t) => (
              <tr key={t.title} className="border-b align-top">
                <td className="py-2 pr-3">
                  <div className={`font-medium ${t.decision === "chosen" ? "" : "text-muted-foreground"}`}>{t.title}</div>
                  <div className="text-xs text-muted-foreground">{t.why}</div>
                </td>
                <td className="px-2 py-2"><Score n={t.trend} why={t.reasons.trend} label="Trend" /></td>
                <td className="px-2 py-2"><Score n={t.fit} why={t.reasons.fit} label="Fit" /></td>
                <td className="px-2 py-2"><Score n={t.ease} why={t.reasons.ease} label="Ease" /></td>
                <td className="px-2 py-2"><Score n={t.goal} why={t.reasons.goal} label="Goal" /></td>
                <td className="px-2 py-2 font-medium">{t.total}</td>
                <td className="py-2 pl-2">
                  <Badge variant={t.decision === "chosen" ? "default" : "secondary"} className={t.decision === "chosen" ? "border-transparent bg-green-600 text-white hover:bg-green-600" : ""}>{t.decision === "chosen" ? "Chosen" : t.decision === "rejected" ? "Rejected" : "Not used"}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Trend, Fit, Ease and Goal are scored 0 to 100. Score = 30% trend + 30% fit + 20% ease + 20% goal.
        {estimated ? " The four scores are the AI's estimates. There is no live web search yet, so Trend and Ease are not measured from real search data." : ""} Bar colours: light green from 85, golden yellow from 65 to 84, red below 65. Hover a bar to read the reason.
      </p>
    </div>
  );
}
