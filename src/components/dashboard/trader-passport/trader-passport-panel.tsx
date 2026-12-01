"use client";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { BadgeCheck, CalendarDays, CheckCircle2, FileUp, IdCard, LoaderCircle, RefreshCw, Send, ShieldCheck, UploadCloud } from "lucide-react";
import { getMyPassport, getPassportFields, submitPassport, uploadPassportFile, type PassportAnswers, type PassportField, type PassportRecord, type PassportSubmission } from "@/services/trader-passport";

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
function initialValue(field: PassportField): string | string[] {
  return field.type === "checkbox" ? [] : "";
}
function isAnswered(value: unknown) {
  if (Array.isArray(value)) return value.length > 0;
  return value !== undefined && value !== null && String(value).trim().length > 0;
}

export function TraderPassportPanel() {
  const [fields, setFields] = useState<PassportField[]>([]);
  const [answers, setAnswers] = useState<PassportAnswers>({});
  const [passport, setPassport] = useState<PassportRecord | null>(null);
  const [submission, setSubmission] = useState<PassportSubmission | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [configuredFields, current] = await Promise.all([getPassportFields(), getMyPassport()]);
      setFields(configuredFields);
      setPassport(current.passport);
      setSubmission(current.submission);
      const saved = current.submission?.answers ?? {};
      const next: PassportAnswers = {};
      for (const field of configuredFields) next[field.key] = saved[field.key] ?? initialValue(field);
      setAnswers(next);
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const requiredCount = useMemo(() => fields.filter((field) => field.required).length, [fields]);
  const completedRequired = useMemo(() => fields.filter((field) => field.required && isAnswered(answers[field.key])).length, [fields, answers]);

  function updateAnswer(key: string, value: string | string[]) {
    setAnswers((current) => ({ ...current, [key]: value }));
  }

  async function onFileChange(field: PassportField, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(""); setNotice("");
    const allowed = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
    if (!allowed.includes(file.type)) {
      setError("Upload a PNG, JPEG, WebP or PDF file.");
      event.target.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("File must be 10 MB or smaller.");
      event.target.value = "";
      return;
    }
    setUploadingKey(field.key);
    try {
      const uploaded = await uploadPassportFile(file);
      updateAnswer(field.key, uploaded.url);
      setNotice(`${field.label}: file uploaded successfully.`);
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setUploadingKey(null);
      event.target.value = "";
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    const missing = fields.find((field) => field.required && !isAnswered(answers[field.key]));
    if (missing) {
      setError(`${missing.label} is required.`);
      document.getElementById(`passport-field-${missing.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitPassport(answers);
      setPassport(result.passport);
      setSubmission(result.submission);
      setNotice("Your Trader Passport has been submitted successfully.");
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setSubmitting(false);
    }
  }

  function renderField(field: PassportField) {
    const value = answers[field.key] ?? initialValue(field);
    const common = { id: `passport-field-${field.key}`, name: field.key, required: field.required, placeholder: field.placeholder ?? "" };
    return (
      <div className="tw-passport-field" key={field.id} id={`passport-field-${field.key}`}>
        <label htmlFor={common.id}>{field.label}{field.required && <span className="tw-passport-required"> *</span>}</label>
        {field.imageUrl && <img className="tw-passport-field-image" src={field.imageUrl} alt="" />}
        {field.type === "textarea" ? (
          <textarea {...common} rows={4} maxLength={10000} value={String(value)} onChange={(e) => updateAnswer(field.key, e.target.value)} />
        ) : ["text", "email", "number", "date"].includes(field.type) ? (
          <input {...common} type={field.type as "text" | "email" | "number" | "date"} maxLength={field.type === "text" ? 500 : undefined} value={String(value)} onChange={(e) => updateAnswer(field.key, field.type === "number" ? e.target.value : e.target.value)} />
        ) : field.type === "select" ? (
          <select id={common.id} name={common.name} required={common.required} value={String(value)} onChange={(e) => updateAnswer(field.key, e.target.value)}>
            <option value="">Choose {field.label.toLowerCase()}</option>
            {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        ) : field.type === "radio" ? (
          <div className="tw-passport-options">
            {field.options.map((option) => <label className="tw-passport-choice" key={option}><input type="radio" name={field.key} value={option} checked={value === option} onChange={() => updateAnswer(field.key, option)} />{option}</label>)}
          </div>
        ) : field.type === "checkbox" ? (
          <div className="tw-passport-options">
            {field.options.map((option) => {
              const selected = Array.isArray(value) ? value : [];
              return <label className="tw-passport-choice" key={option}><input type="checkbox" checked={selected.includes(option)} onChange={(e) => updateAnswer(field.key, e.target.checked ? [...selected, option] : selected.filter((item) => item !== option))} />{option}</label>;
            })}
          </div>
        ) : field.type === "file" ? (
          <div className="tw-passport-upload">
            <label className="tw-passport-upload-button" htmlFor={common.id}><UploadCloud size={17}/>{uploadingKey === field.key ? "Uploading..." : value ? "Replace uploaded file" : "Choose file"}</label>
            <input {...common} id={common.id} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => void onFileChange(field, e)} />
            {typeof value === "string" && value && <a href={value} target="_blank" rel="noreferrer">View uploaded file</a>}
            <small>PNG, JPG, WebP or PDF · Maximum 10 MB</small>
          </div>
        ) : <p className="tw-passport-unsupported">This field type is not supported.</p>}
      </div>
    );
  }

  return (
    <section className="tw-passport-page">
      <header className="tw-passport-hero">
        <div className="tw-passport-hero-icon"><IdCard size={25}/></div>
        <div className="tw-passport-hero-copy"><span>TRADER BRIDGE · PERSONAL TRADING PROFILE</span><h1>Trader Passport</h1><p>Complete your trading profile so your workspace can use your preferences for relevant research and recommendations.</p></div>
        <div className="tw-passport-status"><span className={passport?.status === "COMPLETE" ? "is-complete" : ""}/>{passport?.status ?? "NOT SUBMITTED"}</div>
      </header>

      <div className="tw-passport-progress">
        <div><strong>Profile completion</strong><span>{completedRequired} of {requiredCount} required fields completed</span></div>
        <div className="tw-passport-progress-track"><span style={{ width: `${requiredCount ? (completedRequired / requiredCount) * 100 : 0}%` }}/></div>
      </div>

      {error && <div className="tw-passport-alert is-error" role="alert">{error}</div>}
      {notice && <div className="tw-passport-alert is-success" role="status"><CheckCircle2 size={16}/>{notice}</div>}

      {loading ? (
        <div className="tw-passport-loading"><LoaderCircle size={20}/> Loading your administrator-configured passport form...</div>
      ) : fields.length === 0 ? (
        <div className="tw-passport-empty"><ShieldCheck size={25}/><h2>Passport form is not available yet</h2><p>Your administrator has not published any active Trader Passport fields.</p><button type="button" onClick={() => void load()}><RefreshCw size={15}/> Try again</button></div>
      ) : (
        <form className="tw-passport-form" onSubmit={onSubmit}>
          <div className="tw-passport-form-heading"><div><span>YOUR TRADING DETAILS</span><h2>Tell us about your trading</h2><p>Fields and options are managed by your Trader Bridge administrator.</p></div><span className="tw-passport-field-count">{fields.length} fields</span></div>
          <div className="tw-passport-fields">{fields.map(renderField)}</div>
          <footer className="tw-passport-footer">
            <div className="tw-passport-last-submitted">{submission?.submittedAt ? <><CalendarDays size={15}/> Last submitted {new Date(submission.submittedAt).toLocaleString()}</> : "Your answers are submitted securely to your account."}</div>
            <button type="submit" disabled={submitting || Boolean(uploadingKey)}><Send size={16}/>{submitting ? "Submitting..." : submission ? "Update Trader Passport" : "Submit Trader Passport"}</button>
          </footer>
        </form>
      )}

      {passport && <section className="tw-passport-summary"><div><BadgeCheck size={18}/><strong>Saved trading identity</strong></div><div className="tw-passport-summary-grid">
        <span>Experience<strong>{passport.experience ?? "Not specified"}</strong></span>
        <span>Style<strong>{passport.style ?? "Not specified"}</strong></span>
        <span>Risk profile<strong>{passport.riskProfile ?? "Not specified"}</strong></span>
        <span>Markets<strong>{passport.markets?.join(", ") || "Not specified"}</strong></span>
      </div></section>}
    </section>
  );
}
