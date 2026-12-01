"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getCurrentUser } from "@/services/auth";
import { getSubscriptionAccess, type SubscriptionAccess } from "@/services/subscription-access";
import { Workspace } from "@/components/dashboard/workspace";
import { WorkspaceLoadingScreen } from "@/components/workspace-loading";
export function DashboardGate({ initialTab = "Overview" }: { initialTab?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [moduleAccess, setModuleAccess] = useState<SubscriptionAccess | null>(null);
  useEffect(() => {
    let active = true;
    async function verifySession() {
      try {
        await getCurrentUser();
        // Older API deployments may not expose the new entitlement endpoint yet.
        // In that case keep the current dashboard behavior until the API is upgraded.
        const access = await getSubscriptionAccess().catch(() => null);
        if (active) {
          setModuleAccess(access);
          setReady(true);
        }
      } catch {
        if (active) router.replace(`/login?next=${encodeURIComponent(pathname && pathname.startsWith("/dashboard") ? pathname : "/dashboard")}`);
      }
    }
    void verifySession();
    return () => { active = false; };
  }, [router, pathname]);
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const refreshAccess = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const access = await getSubscriptionAccess();
        if (!cancelled) setModuleAccess(access);
      } catch {
        // Keep the last known access snapshot if the API is temporarily unavailable.
      }
    };
    const onFocus = () => { void refreshAccess(); };
    const onVisibility = () => { if (document.visibilityState === "visible") void refreshAccess(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => { void refreshAccess(); }, 30_000);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [ready]);
  if (!ready) return <WorkspaceLoadingScreen message="Verifying your secure account session" />;
  return <Workspace initialTab={initialTab} moduleAccess={moduleAccess} />;
}
