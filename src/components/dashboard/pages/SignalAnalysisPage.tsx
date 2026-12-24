import type { ReactNode } from "react";

export function SignalAnalysisPageFrame({ children }: { children?: ReactNode }) {
  return (
    <section className="dashboard-module-page dashboard-module-signal-analysis" data-dashboard-page="AI Signal Analysis">
      {children}
    </section>
  );
}
