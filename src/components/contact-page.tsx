"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "@/services/api-client";
import {
  ArrowUpRight,
  Check,
  CircleHelp,
  Mail,
  MessageSquareText,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

type ContactRequestResponse = {
  success?: boolean;
  leadId?: string;
  enquiryId?: string;
  message?: string;
};

export function ContactPage() {
  const [saved, setSaved] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  // V39 crypto scroll direction listener
  useEffect(() => {
    const root = document.documentElement;
    let lastY = window.scrollY;
    const onScroll = () => {
      const nextY = window.scrollY;
      if (Math.abs(nextY - lastY) < 3) return;
      root.dataset.scrollDirection = nextY > lastY ? "down" : "up";
      lastY = nextY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const request = {
      name: String(form.get("name") ?? "").trim(),
      email: String(form.get("email") ?? "").trim().toLowerCase(),
      subject: String(form.get("topic") ?? "General enquiry").trim(),
      message: String(form.get("message") ?? "").trim(),
      source: "WEBSITE",
    };

    if (request.name.length < 2 || !/^\S+@\S+\.\S+$/.test(request.email)) {
      setError("Please enter your name and a valid email address.");
      return;
    }
    if (request.message.length < 10 || request.message.length > 3000) {
      setError("Your message must be between 10 and 3,000 characters.");
      return;
    }

    setSending(true);
    setError("");
    try {
      const response = await apiRequest<ContactRequestResponse>("/public/contact", {
        method: "POST",
        body: JSON.stringify(request),
      });
      if (!response?.success || !response.enquiryId) {
        throw new Error(response?.message || "We could not submit your message. Please try again.");
      }
      setSaved(true);
      formElement.reset();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "We could not send your message. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <>
<main className="twai-contact-page">
      
      <div className="twai-contact-orb twai-contact-orb-one" aria-hidden="true" />
      <div className="twai-contact-orb twai-contact-orb-two" aria-hidden="true" />

      <section className="twai-contact-hero">
        <span className="twai-contact-eyebrow"><span /> CONTACT TRADER BRIDGE</span>
        <h1>We’re here to help you<br /><span>move with clarity.</span></h1>
        <p className="twai-contact-lede">
          Tell us what you’re working on. Reach out about the platform, account
          questions, product feedback, or a potential partnership.
        </p>
      </section>

      <section className="twai-contact-layout" aria-label="Contact options and message form">
        <aside className="twai-contact-aside">
          <article className="twai-contact-info-card">
            <span className="twai-contact-info-icon"><MessageSquareText size={20} /></span>
            <h2>Product & platform</h2>
            <p>Questions about AI tools, broker research, market insights, or your workspace.</p>
          </article>
          <article className="twai-contact-info-card">
            <span className="twai-contact-info-icon twai-contact-icon-mint"><CircleHelp size={20} /></span>
            <h2>Help & feedback</h2>
            <p>Share a problem, suggest an improvement, or tell us what would make the experience better.</p>
          </article>
          <article className="twai-contact-info-card">
            <span className="twai-contact-info-icon twai-contact-icon-peach"><ShieldCheck size={20} /></span>
            <h2>Privacy-minded</h2>
            <p>Only include information needed to understand your request. Never send passwords or private keys.</p>
          </article>
          <div className="twai-contact-note">
            <Mail size={16} />
            <span>Messages are delivered to our team and appear in the admin Sales & Leads workspace.</span>
          </div>
        </aside>

        <div className="twai-contact-form-card">
          <div className="twai-contact-form-heading">
            <div>
              <span>LET’S START A CONVERSATION</span>
              <h2>Send us a message</h2>
            </div>
            <span className="twai-contact-form-spark"><Sparkles size={20} /></span>
          </div>

          {saved ? (
            <div className="twai-contact-success" role="status">
              <span><Check size={25} /></span>
              <h3>Your message has been received.</h3>
              <p>
                Your enquiry has been added to our support queue. Our team can
                review it in the Sales & Leads workspace and follow up using your email address.
              </p>
              <button type="button" onClick={() => setSaved(false)}>Write another message</button>
            </div>
          ) : (
            <form className="twai-contact-form" onSubmit={submit}>
              <div className="twai-contact-field-grid">
                <label>
                  <span>Your name</span>
                  <input name="name" autoComplete="name" placeholder="Your name" minLength={2} maxLength={80} required />
                </label>
                <label>
                  <span>Email address</span>
                  <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
                </label>
              </div>
              <label>
                <span>What can we help with?</span>
                <select name="topic" defaultValue="General enquiry">
                  <option>General enquiry</option>
                  <option>Platform support</option>
                  <option>Account and access</option>
                  <option>Product feedback</option>
                  <option>Partnership enquiry</option>
                </select>
              </label>
              <label>
                <span>Your message</span>
                <textarea name="message" rows={6} minLength={10} maxLength={3000} placeholder="Tell us a little about what you need…" required />
              </label>
              {error && <p className="twai-contact-error" role="alert">{error}</p>}
              <div className="twai-contact-submit-row">
                <p>Do not include passwords, payment details, or private keys.</p>
                <button className="twai-contact-submit" type="submit" disabled={sending}>
                  {sending ? "Sending…" : "Send message"} <Send size={15} />
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      <footer className="twai-contact-footer">
        <span>© 2026 Trader Bridge</span>
        <a href="/">Return to the platform <ArrowUpRight size={13} /></a>
      </footer>
    </main>
    </>
  );
}
