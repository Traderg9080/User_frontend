"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { ArrowRight, Eye, EyeOff, X } from "lucide-react";
import { loginUser, registerUser } from "@/services/auth";

type Mode = "login" | "register";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Password must contain at least 8 characters."),
});
const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters.").max(60, "Name must be 60 characters or fewer."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
  confirmPassword: z.string(),
  terms: z.literal("on", { message: "Please accept the terms to continue." }),
}).refine((v) => v.password === v.confirmPassword, {
  path: ["confirmPassword"], message: "Passwords do not match.",
});

/** Popup shown on the home page when a visitor sends a question without being signed in. */
export function AuthGateModal({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const [mode, setMode] = useState<Mode>("register");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => firstRef.current?.focus(), 60);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(t);
    };
  }, [open, onClose, mode]);

  if (!open) return null;

  function change(next: Mode) { setMode(next); setError(""); setFieldErrors({}); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setFieldErrors({});
    const raw = Object.fromEntries(new FormData(event.currentTarget).entries());
    const parsed = mode === "login" ? loginSchema.safeParse(raw) : registerSchema.safeParse(raw);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? "form")] = issue.message;
      setFieldErrors(next); return;
    }
    setBusy(true);
    try {
      const email = String(raw.email ?? "").trim().toLowerCase();
      const password = String(raw.password ?? "");
      if (mode === "register") {
        await registerUser({ name: String(raw.name ?? "").trim(), email, password });
      }
      await loginUser({ email, password });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="twai-gate-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="twai-gate-modal" role="dialog" aria-modal="true" aria-labelledby="twai-gate-title">
        <button type="button" className="twai-gate-close" aria-label="Close" onClick={onClose}><X size={18} /></button>
        <p className="twai-gate-eyebrow">TRADER BRIDGE</p>
        <h2 id="twai-gate-title">{mode === "login" ? "Sign in to continue" : "Create an account to continue"}</h2>
        <p className="twai-gate-sub">Your question is saved. {mode === "login" ? "Sign in" : "Sign up"} and we will open the AI assistant with it ready.</p>

        <div className="twai-gate-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "is-active" : ""} onClick={() => change("register")}>Sign up</button>
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "is-active" : ""} onClick={() => change("login")}>Sign in</button>
        </div>

        <form className="twai-gate-form" onSubmit={submit} noValidate key={mode}>
          {mode === "register" && (
            <label>Full name
              <input ref={firstRef} name="name" autoComplete="name" placeholder="Your full name" maxLength={60} aria-invalid={!!fieldErrors.name} />
              {fieldErrors.name && <small>{fieldErrors.name}</small>}
            </label>
          )}
          <label>Email address
            <input ref={mode === "login" ? firstRef : undefined} name="email" type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={!!fieldErrors.email} />
            {fieldErrors.email && <small>{fieldErrors.email}</small>}
          </label>
          <label>Password
            <span className="twai-gate-password">
              <input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="At least 8 characters" aria-invalid={!!fieldErrors.password} />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </span>
            {fieldErrors.password && <small>{fieldErrors.password}</small>}
          </label>
          {mode === "register" && (
            <>
              <label>Confirm password
                <input name="confirmPassword" type="password" autoComplete="new-password" placeholder="Re-enter password" aria-invalid={!!fieldErrors.confirmPassword} />
                {fieldErrors.confirmPassword && <small>{fieldErrors.confirmPassword}</small>}
              </label>
              <label className="twai-gate-terms"><input name="terms" type="checkbox" /> <span>I agree to the Terms and Privacy Policy.</span></label>
              {fieldErrors.terms && <small className="twai-gate-error-line">{fieldErrors.terms}</small>}
            </>
          )}
          {error && <p className="twai-gate-alert" role="alert">{error}</p>}
          <button type="submit" className="twai-gate-submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={16} />
          </button>
        </form>

        <p className="twai-gate-switch">
          {mode === "login"
            ? <>New here? <button type="button" onClick={() => change("register")}>Create account</button></>
            : <>Already have an account? <button type="button" onClick={() => change("login")}>Sign in</button></>}
        </p>
      </div>
    </div>
  );
}
