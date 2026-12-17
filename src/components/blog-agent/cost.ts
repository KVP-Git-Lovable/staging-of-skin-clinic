import type { RunUsage } from "./types";

// An ESTIMATE of what a run costs, in rupees. It uses Google's published rates for the models the
// Lovable AI Gateway calls. Lovable's own billing may differ, so this is a guide, not an invoice.
// These are the starting numbers; an admin can change them in Settings > Advanced.
export const RATES = {
  usdToInr: 90,
  textInUsdPerMillion: 0.5,
  textOutUsdPerMillion: 3.0,
  imageUsd: { fast: 0.067, standard: 0.067, premium: 0.134 } as Record<string, number>,
  /** Typical size of a call that came back without a token count. */
  guess: { tokensIn: 6000, tokensOut: 3000 },
};

export interface GatewayUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
}

/** Uses the rates an admin saved in the Blog Agent's advanced settings (see policy.ts). */
export function setRates(r: { usdToInr: number; textInUsdPerMillion: number; textOutUsdPerMillion: number; imageUsd: Record<string, number> }) {
  RATES.usdToInr = r.usdToInr;
  RATES.textInUsdPerMillion = r.textInUsdPerMillion;
  RATES.textOutUsdPerMillion = r.textOutUsdPerMillion;
  RATES.imageUsd = { ...RATES.imageUsd, ...r.imageUsd };
}

/** Adds up what each AI call used during one run. */
export class UsageMeter {
  /** The Blog Agent run these calls belong to. Sent with each call so the server can apply the run's cap. */
  runId?: string;
  calls = 0;
  tokensIn = 0;
  tokensOut = 0;
  guessedCalls = 0;
  imageUsd = 0;
  images = 0;

  add(u?: GatewayUsage | null) {
    this.calls += 1;
    const i = Number(u?.prompt_tokens);
    const o = Number(u?.completion_tokens);
    if (Number.isFinite(i) && Number.isFinite(o) && (i > 0 || o > 0)) {
      this.tokensIn += i;
      this.tokensOut += o;
    } else {
      this.guessedCalls += 1;
      this.tokensIn += RATES.guess.tokensIn;
      this.tokensOut += RATES.guess.tokensOut;
    }
  }
  addImage(quality: string) {
    this.images += 1;
    this.imageUsd += RATES.imageUsd[quality] ?? RATES.imageUsd.standard;
  }
  get estimateInr(): number {
    const usd = (this.tokensIn / 1e6) * RATES.textInUsdPerMillion + (this.tokensOut / 1e6) * RATES.textOutUsdPerMillion + this.imageUsd;
    return Math.round(usd * RATES.usdToInr * 100) / 100;
  }
  toUsage(): RunUsage {
    return { calls: this.calls, tokensIn: this.tokensIn, tokensOut: this.tokensOut, images: this.images, estimateInr: this.estimateInr, guessedCalls: this.guessedCalls };
  }
}

export const inr = (n: number) => `₹${n < 10 ? n.toFixed(2) : Math.round(n)}`;
