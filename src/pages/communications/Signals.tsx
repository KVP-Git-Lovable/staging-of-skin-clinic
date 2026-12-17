import { Radar } from "lucide-react";
import SignalsTab from "@/features/signals/SignalsTab";

export default function Signals() {
  return (
    <div>
      <div className="page-header">
        <h1 className="page-title flex items-center gap-2">
          <Radar className="h-6 w-6 text-primary" /> Triggers &amp; Signals
        </h1>
        <p className="page-subtitle">Part of the Communications Center</p>
      </div>
      <SignalsTab />
    </div>
  );
}
