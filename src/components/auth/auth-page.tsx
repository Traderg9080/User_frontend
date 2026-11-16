"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { ArrowRight, ArrowUpRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

type Mode = "login" | "register" | "forgot";

type AuthPageProps = { initialMode?: Mode };

type DemoUser = { name: string; email: string; password: string };
const DEMO_USER_KEY = "twai-demo-user";
const DEMO_SESSION_KEY = "twai-demo-session";
const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Password must contain at least 8 characters."),
});
const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters.").max(60, "Name must be 60 characters or fewer."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
  confirmPassword: z.string(),
  terms: z.literal("on", { error: "Please accept the terms to continue." }),
}).refine((v) => v.password === v.confirmPassword, {
  path: ["confirmPassword"], message: "Passwords do not match.",
});
const forgotSchema = z.object({ email: z.string().trim().email("Enter a valid email address.") });

export default function AuthPage({ initialMode = "login" }: AuthPageProps) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  function changeMode(next: Mode) {
    setMode(next); setMessage(""); setError(""); setFieldErrors({});
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(""); setError(""); setFieldErrors({});
    const form = new FormData(event.currentTarget);
    const raw = Object.fromEntries(form.entries());
    const parsed = mode === "login" ? loginSchema.safeParse(raw)
      : mode === "register" ? registerSchema.safeParse(raw)
      : forgotSchema.safeParse(raw);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? "form")] = issue.message;
      setFieldErrors(next); return;
    }

    // Frontend-only demo authentication. No API calls are made in this phase.
    setBusy(true);
    try {
      if (mode === "forgot") {
        setMessage("Demo mode: password reset flow validated. No email was sent.");
        return;
      }

      if (mode === "register") {
        const user: DemoUser = {
          name: String(raw.name ?? "").trim(),
          email: String(raw.email ?? "").trim().toLowerCase(),
          password: String(raw.password ?? ""),
        };
        localStorage.setItem(DEMO_USER_KEY, JSON.stringify(user));
        localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({
          name: user.name,
          email: user.email,
          signedInAt: new Date().toISOString(),
        }));
        window.location.assign("/dashboard");
        return;
      }

      const email = String(raw.email ?? "").trim().toLowerCase();
      const password = String(raw.password ?? "");
      const stored = localStorage.getItem(DEMO_USER_KEY);
      const savedUser = stored ? (JSON.parse(stored) as DemoUser) : null;
      // Demo convenience: first valid login creates a local demo identity.
      if (savedUser && (savedUser.email !== email || savedUser.password !== password)) {
        setError("Email or password does not match the locally registered demo account.");
        return;
      }
      const user = savedUser ?? { name: email.split("@")[0] || "Trader", email, password };
      if (!savedUser) localStorage.setItem(DEMO_USER_KEY, JSON.stringify(user));
      localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({
        name: user.name,
        email: user.email,
        signedInAt: new Date().toISOString(),
      }));
      window.location.assign("/dashboard");
    } catch {
      setError("Browser storage is unavailable. Please enable local storage and try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "login" ? "Welcome back." : mode === "register" ? "Create your account." : "Reset your password.";
  return (
    <main className="auth-page">
<section className="auth-layout">
        <div className="auth-story">
          <span className="auth-kicker"><ShieldCheck size={14}/> YOUR TRADING WORKSPACE</span>
          <h1>A clearer view.<br/><span>One step at a time.</span></h1>
          <p>Bring your market research, trading tools and personal workflow together in Trader World AI.</p>
          <div className="auth-trust"><LockKeyhole size={16}/><span>Demo mode: your sample account is stored locally in this browser. No backend or API is used.</span></div>
          <div className="auth-security-float" aria-label="Risk and security tools">
            <span className="auth-security-float-icon"><ShieldCheck size={16} /></span>
            <span><strong>Risk-aware workspace</strong><small>Security &amp; risk tools</small></span>
          </div>
        </div>
        <div className="auth-card">
          <div className="auth-card-head"><span className="auth-icon"><Mail size={19}/></span><p className="eyebrow">TRADER WORLD AI</p><h2>{title}</h2><p>{mode === "login" ? "Sign in to continue to your workspace." : mode === "register" ? "Set up your personal trading workspace." : "Enter your email and we'll send reset instructions if an account exists."}</p></div>
          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === "register" && <label>Full name<input name="name" autoComplete="name" placeholder="Your full name" maxLength={60} aria-invalid={!!fieldErrors.name}/>{fieldErrors.name && <small className="auth-error">{fieldErrors.name}</small>}</label>}
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required aria-invalid={!!fieldErrors.email}/>{fieldErrors.email && <small className="auth-error">{fieldErrors.email}</small>}</label>
            {mode !== "forgot" && <label>Password<div className="auth-password"><input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="At least 8 characters" minLength={8} required aria-invalid={!!fieldErrors.password}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>{fieldErrors.password && <small className="auth-error">{fieldErrors.password}</small>}</label>}
            {mode === "register" && <><label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" placeholder="Re-enter password" required aria-invalid={!!fieldErrors.confirmPassword}/>{fieldErrors.confirmPassword && <small className="auth-error">{fieldErrors.confirmPassword}</small>}</label><label className="auth-terms"><input name="terms" type="checkbox"/> <span>I agree to the Terms and Privacy Policy.</span></label>{fieldErrors.terms && <small className="auth-error">{fieldErrors.terms}</small>}</>}
            {mode === "login" && <div className="auth-forgot"><button type="button" onClick={() => changeMode("forgot")}>Forgot password?</button></div>}
            {error && <p className="auth-alert" role="alert">{error}</p>}
            {message && <p className="auth-success" role="status">{message}</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : "Send reset instructions"} <ArrowRight size={16}/></button>
          </form>
          <div className="auth-switch">{mode === "login" ? <>New to Trader World AI? <button onClick={() => changeMode("register")}>Create account</button></> : mode === "register" ? <>Already have an account? <button onClick={() => changeMode("login")}>Sign in</button></> : <button onClick={() => changeMode("login")}>Back to sign in</button>}</div>
        </div>
      </section>
      <footer className="auth-footer">© 2026 Trader World AI · Trading involves risk. Always do your own research.</footer>
    </main>
  );
}
