import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { getSourceOptions } from "./api";

/** Optional sources and whether their key has been added. */
export default function SourceOptions() {
  const options = useQuery({ queryKey: ["signal-source-options"], queryFn: getSourceOptions, retry: false, staleTime: Infinity });
  const configured = options.data?.apify.configured;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
      <span className="font-medium">Additional options:</span>
      <Badge variant="outline" className="font-normal">Apify</Badge>
      <span>{configured ? "API key added. Find Signals reads business websites and their public Facebook and Instagram posts." : "No API key added, so it is not used."}</span>
    </div>
  );
}
