import { PenLine } from "lucide-react";
import BlogAgentTab from "@/components/blog-agent/BlogAgentTab";

export default function BlogAgent() {
  return (
    <div>
      <div className="page-header">
        <h1 className="page-title flex items-center gap-2">
          <PenLine className="h-6 w-6 text-primary" /> Blog Agent
        </h1>
        <p className="page-subtitle">Part of the Communications Center</p>
      </div>
      <BlogAgentTab />
    </div>
  );
}
