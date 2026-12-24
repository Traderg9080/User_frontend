"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Workspace } from "@/components/dashboard/workspace";
import { WorkspaceLoadingScreen } from "@/components/workspace-loading";
import { clearStoredAccessToken, getCurrentUser, getStoredAccessToken } from "@/services/auth";

export function HomeDashboardEntry() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    async function resolveEntry() {
      // Always validate with the server. Some deployments use an HttpOnly cookie,
      // so a valid authenticated session may exist even when no JS-readable token is present.
      const token = getStoredAccessToken();
      try {
        await getCurrentUser();
        if (active) router.replace("/dashboard");
      } catch {
        // Only clear browser token storage when a token actually existed.
        // A missing token does not rule out a valid cookie session; the API check above does.
        if (token) clearStoredAccessToken();
        if (active) setReady(true);
      }
    }
    void resolveEntry();
    return () => { active = false; };
  }, [router]);

  if (!ready) return <WorkspaceLoadingScreen message="Opening your Trader Bridge workspace" />;
  return <Workspace initialTab="AI assistant" guestMode />;
}
