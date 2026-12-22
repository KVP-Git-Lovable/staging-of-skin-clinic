import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { getSourceOptions } from "./api";

/** Optional sources that are listed but not used for any search. */
export default function SourceOptions() {
  const options = useQuery({ queryKey: ["signal-source-options"], queryFn: getSourceOptions, retry: false, staleTime: Infinity });
  const configured = options.data?.apify.configured;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
      <span className="font-medium">Additional options:</span>
      <Badge variant="outline" className="font-normal">Apify</Badge>
      <span>Not included in any search. Its terms and the platforms' rules are still under review.{configured ? " API key added." : " No API key added."}</span>
    </div>
  );
}
