"use client";
import { useCallback, useEffect, useState } from "react";
import { getUserProfile, type UserProfile } from "@/services/profile";

export function useUserProfile(enabled = true) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshProfile = useCallback(async () => {
    if (!enabled) throw new Error("Sign in to access your profile.");
    setError("");
    try {
      const next = await getUserProfile();
      setProfile(next);
      return next;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your profile.");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setProfile(null);
      setLoading(false);
      setError("");
      return;
    }
    let active = true;
    const load = () => {
      void getUserProfile()
        .then((next) => { if (active) { setProfile(next); setError(""); } })
        .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load your profile."); })
        .finally(() => { if (active) setLoading(false); });
    };

    load();
    const onFocus = () => load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 15_000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);

  return { profile, loading, error, setProfile, refreshProfile };
}
