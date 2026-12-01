"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookMarked, LoaderCircle, Plus, Search, Trash2 } from "lucide-react";
import { apiRequest } from "@/services/api-client";

type SavedAnalysisRecord = {
  id: string;
  title: string;
  symbol: string | null;
  market: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
};

type ApiResult<T> = { success: boolean; data: T; message?: string };

export default function SavedAnalysis() {
  const [items, setItems] = useState<SavedAnalysisRecord[]>([]);
  const [title, setTitle] = useState("");
  const [symbol, setSymbol] = useState("");
  const [market, setMarket] = useState("");
  const [content, setContent] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<ApiResult<SavedAnalysisRecord[]>>("/user/saved-analysis");
      setItems(Array.isArray(response.data) ? response.data : []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load saved analysis.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError("Add a title and analysis content before saving.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await apiRequest<ApiResult<SavedAnalysisRecord>>("/user/saved-analysis", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), symbol: symbol.trim() || null, market: market || null, content: content.trim() })
      });
      if (!response.success || !response.data?.id) throw new Error("The analysis was not saved.");
      setItems((current) => [response.data, ...current.filter((item) => item.id !== response.data.id)]);
      setTitle("");
      setSymbol("");
      setMarket("");
      setContent("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save this analysis.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await apiRequest<ApiResult<never>>(`/user/saved-analysis/${encodeURIComponent(id)}`, { method: "DELETE" });
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to delete this analysis.");
    }
  }

  const filtered = items.filter((item) => `${item.title} ${item.symbol ?? ""} ${item.market ?? ""} ${item.content}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <section className="panel tool-panel saved-analysis-workspace" aria-labelledby="saved-analysis-heading">
      <div className="saved-analysis-heading-row">
        <div>
          <span className="workspace-greeting">YOUR RESEARCH LIBRARY</span>
          <h3 id="saved-analysis-heading">Saved analysis</h3>
          <p className="muted">Keep market research, trade theses and analysis notes in your account.</p>
        </div>
        <span className="saved-analysis-count"><BookMarked size={15} /> {items.length} saved</span>
      </div>

      <form onSubmit={save} className="saved-analysis-form">
        <label htmlFor="saved-analysis-title">Analysis title</label>
        <input id="saved-analysis-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="e.g. EUR/USD weekly outlook" required />
        <div className="saved-analysis-meta-fields">
          <div>
            <label htmlFor="saved-analysis-symbol">Symbol (optional)</label>
            <input id="saved-analysis-symbol" value={symbol} onChange={(event) => setSymbol(event.target.value)} maxLength={40} placeholder="EUR/USD, BTC/USD..." />
          </div>
          <div>
            <label htmlFor="saved-analysis-market">Market (optional)</label>
            <select id="saved-analysis-market" value={market} onChange={(event) => setMarket(event.target.value)}>
              <option value="">Select market</option>
              <option value="FOREX">Forex</option>
              <option value="CRYPTO">Crypto</option>
              <option value="EQUITY">Equity</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>
        <label htmlFor="saved-analysis-content">Analysis / research notes</label>
        <textarea id="saved-analysis-content" value={content} onChange={(event) => setContent(event.target.value)} maxLength={20000} rows={6} placeholder="Write or paste your market thesis, key levels, catalysts, risks and conclusion..." required />
        <div className="saved-analysis-form-footer">
          <small className="muted">{content.length.toLocaleString()} / 20,000 characters</small>
          <button className="button button-primary button-small" type="submit" disabled={saving}>
            {saving ? <LoaderCircle size={15} className="saved-analysis-spinner" /> : <Plus size={15} />}
            {saving ? "Saving..." : "Save analysis"}
          </button>
        </div>
      </form>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="saved-analysis-list-heading">
        <h4>Your saved research</h4>
        <label className="saved-analysis-search"><Search size={15} /><input aria-label="Search saved analysis" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search saved analysis" /></label>
      </div>

      {loading ? <p className="muted">Loading your saved analysis...</p> : filtered.length ? (
        <div className="saved-analysis-list">
          {filtered.map((item) => (
            <article className="saved-analysis-card" key={item.id}>
              <div className="saved-analysis-card-main">
                <div className="saved-analysis-card-title-row">
                  <h4>{item.title}</h4>
                  <button type="button" className="icon-button" aria-label={`Delete ${item.title}`} onClick={() => void remove(item.id)}><Trash2 size={16} /></button>
                </div>
                <div className="saved-analysis-tags">
                  {item.symbol && <span>{item.symbol}</span>}
                  {item.market && <span>{item.market}</span>}
                  <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
                </div>
                <p className="saved-analysis-content">{item.content}</p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <BookMarked size={28} />
          <h3>{query ? "No matching analysis" : "Your research library is empty"}</h3>
          <p>{query ? "Try another search term." : "Save your first market thesis or research note above."}</p>
        </div>
      )}
    </section>
  );
}
