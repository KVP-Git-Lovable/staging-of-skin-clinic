import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface MetaAdSetOption {
  id: string;
  name: string;
  status: string;
  start_at: string | null;
  end_at: string | null;
  campaign_name: string | null;
  audience_name: string | null;
  audience_row_count: number | null;
}

export interface JourneyMetaLink {
  node_id: string;
  ad_set_id: string;
  pushed_count: number;
  applied_at: string | null;
  applied_start_at: string | null;
  applied_end_at: string | null;
  applied_budget: number | null;
  applied_budget_type: string | null;
  spend_amount: number | null;
  last_error: string | null;
  paused_by_journey: boolean;
}

/** What the Meta Ad step needs: ad sets it can feed, this journey's links, and other journeys using the same ad sets. */
export function useJourneyMeta(journeyId: string, enabled: boolean) {
  const adSets = useQuery({
    queryKey: ["comms-meta-ad-sets"],
    enabled,
    queryFn: async (): Promise<MetaAdSetOption[]> => {
      // Only published ad sets that already target a custom audience can be fed by a journey.
      const { data, error } = await supabase
        .from("social_ad_sets")
        .select("id, name, status, start_at, end_at, social_campaigns(name), social_custom_audiences(name, row_count)")
        .not("external_id", "is", null)
        .not("custom_audience_id", "is", null)
        .order("name");
      if (error) throw error;
      return (data ?? []).map((a) => {
        const campaign = a.social_campaigns as unknown as { name: string } | null;
        const audience = a.social_custom_audiences as unknown as { name: string; row_count: number } | null;
        return {
          id: a.id, name: a.name, status: a.status, start_at: a.start_at, end_at: a.end_at,
          campaign_name: campaign?.name ?? null, audience_name: audience?.name ?? null, audience_row_count: audience?.row_count ?? null,
        };
      });
    },
  });

  const links = useQuery({
    queryKey: ["comms-journey-meta-links", journeyId],
    enabled,
    queryFn: async (): Promise<Record<string, JourneyMetaLink>> => {
      const { data, error } = await supabase.from("comms_journey_meta_ad_links").select("*").eq("journey_id", journeyId);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((l) => [l.node_id, l as JourneyMetaLink]));
    },
  });

  const sharing = useQuery({
    queryKey: ["comms-journey-meta-sharing", journeyId],
    enabled,
    queryFn: async (): Promise<Record<string, string[]>> => {
      const { data, error } = await supabase
        .from("comms_journey_meta_ad_links")
        .select("ad_set_id, comms_journeys(name)")
        .neq("journey_id", journeyId);
      if (error) throw error;
      const out: Record<string, string[]> = {};
      for (const row of data ?? []) {
        const name = (row.comms_journeys as unknown as { name: string } | null)?.name;
        if (name) out[row.ad_set_id] = [...(out[row.ad_set_id] ?? []), name];
      }
      return out;
    },
  });

  return {
    adSets: adSets.data ?? [],
    links: links.data ?? {},
    sharing: sharing.data ?? {},
    error: (adSets.error ?? links.error) as Error | null,
  };
}
