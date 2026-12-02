"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Clock3, RefreshCw, Users, Vote } from "lucide-react";
import { apiRequest } from "@/services/api-client";
import "./polls-voting.css";

type PollOption = { id: string; label: string; position: number; votes: number; imageData?: string | null; image_data?: string | null; image?: string | null; imageUrl?: string | null };
type Poll = {
  id: string;
  question: string;
  description: string;
  category: string;
  status: "ACTIVE" | "CLOSED" | "DRAFT" | "ARCHIVED";
  startsAt: string | null;
  endsAt: string | null;
  allowMultiple: boolean;
  showResults: boolean;
  totalVotes: number;
  options: PollOption[];
  hasVoted: boolean;
  myOptionIds: string[];
  resultsVisible: boolean;
  bannerImage?: string | null;
  banner_image?: string | null;
  coverImage?: string | null;
  icon?: string | null;
  themeColor?: string | null;
  theme_color?: string | null;
  createdAt?: string | null;
  created_at?: string | null;
};
type PollsResponse = { success?: boolean; data?: { polls?: Poll[] }; polls?: Poll[]; message?: string };
type VoteResponse = { success?: boolean; data?: { poll?: Poll }; message?: string };

function dateLabel(value: string | null): string {
  if (!value) return "Open until closed";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Scheduled" : `Closes ${date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
}

function PollCard({
  poll,
  selected,
  submitting,
  onToggle,
  onVote,
  onView,
}: {
  poll: Poll;
  selected: string[];
  submitting: boolean;
  onToggle: (optionId: string) => void;
  onVote: () => void;
  onView: () => void;
}) {
  const canSubmit = selected.length > 0 && !submitting;
  const resultsVisible = poll.resultsVisible || poll.hasVoted;
  return (
    <article className="poll-vote-card">
      <div className="poll-vote-card-topline">
        <span className="poll-vote-category">{poll.category || "Community"}</span>
        <span className="poll-vote-deadline"><Clock3 size={13} /> {dateLabel(poll.endsAt)}</span>
      </div>
      {(poll.bannerImage || poll.banner_image || poll.coverImage) && (
        <button
          type="button"
          className="poll-vote-banner"
          onClick={onView}
          aria-label="View poll image and details"
        >
          <img
            src={(poll.bannerImage || poll.banner_image || poll.coverImage) ?? ""}
            alt=""
            loading="lazy"
          />
        </button>
      )}
      <div className="poll-vote-question-row">
        <div className="poll-vote-icon">{poll.icon || <Vote size={18} />}</div>
        <div className="poll-vote-question-copy">
          <h3>{poll.question}</h3>
          {poll.description && <p>{poll.description}</p>}
        </div>
      </div>

      <div className={`poll-vote-options ${resultsVisible ? "show-results" : ""}`}>
        {poll.options.map((option) => {
          const isSelected = selected.includes(option.id) || poll.myOptionIds.includes(option.id);
          const percentage = poll.totalVotes > 0 ? Math.round((option.votes / poll.totalVotes) * 100) : 0;
          return (
            <button
              type="button"
              key={option.id}
              className={`poll-vote-option${isSelected ? " is-selected" : ""}${resultsVisible ? " is-result" : ""}`}
              onClick={() => !poll.hasVoted && !submitting && onToggle(option.id)}
              disabled={poll.hasVoted || submitting}
              aria-pressed={isSelected}
            >
              {resultsVisible ? (
                <>
                  <span className="poll-vote-option-result-fill" style={{ width: `${percentage}%` }} />
                  <span className="poll-vote-option-label">{(option.imageData || option.image_data || option.image || option.imageUrl) && <img className="poll-vote-option-image" src={(option.imageData || option.image_data || option.image || option.imageUrl) ?? ""} alt="" loading="lazy" />}<span>{option.label}</span>{poll.myOptionIds.includes(option.id) && <CheckCircle2 size={14} />}</span>
                  <strong className="poll-vote-option-percentage">{percentage}%</strong>
                  <small className="poll-vote-option-count">{option.votes}</small>
                </>
              ) : (
                <>
                  <span className={`poll-vote-choice-mark ${poll.allowMultiple ? "is-check" : "is-radio"}`}>{isSelected ? <CheckCircle2 size={15} /> : null}</span>
                  <span className="poll-vote-option-label">{(option.imageData || option.image_data || option.image || option.imageUrl) && <img className="poll-vote-option-image" src={(option.imageData || option.image_data || option.image || option.imageUrl) ?? ""} alt="" loading="lazy" />}<span>{option.label}</span></span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="poll-vote-card-footer">
        <span className="poll-vote-total"><Users size={14} /> {poll.totalVotes} {poll.totalVotes === 1 ? "vote" : "votes"}{poll.allowMultiple ? " · Select all that apply" : ""}</span>
        <div className="poll-vote-card-actions">
          <button type="button" className="poll-vote-view" onClick={onView}>View poll <span aria-hidden="true">↗</span></button>
        {poll.hasVoted ? (
          <span className="poll-vote-submitted"><CheckCircle2 size={15} /> Your vote is recorded</span>
        ) : (
          <button type="button" className="poll-vote-submit" onClick={onVote} disabled={!canSubmit}>
            {submitting ? "Submitting…" : "Submit vote"}
          </button>
        )}
        </div>
      </div>
    </article>
  );
}

export function PollsVotingPage({ children }: { children?: ReactNode }) {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submittingPoll, setSubmittingPoll] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewPollId, setViewPollId] = useState<string | null>(null);
  const [pollFilter, setPollFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [pollSort, setPollSort] = useState("newest");
  const pollRailRef = useRef<HTMLDivElement | null>(null);

  const loadPolls = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const response = await apiRequest<PollsResponse>("/user/polls");
      setPolls(response.data?.polls ?? response.polls ?? []);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load community polls.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void loadPolls(); }, [loadPolls]);

  const activeCount = useMemo(() => polls.length, [polls]);
  const viewPoll = useMemo(() => polls.find((poll) => poll.id === viewPollId) ?? null, [polls, viewPollId]);
  const pollCategories = useMemo(
    () => Array.from(new Set(polls.map((poll) => poll.category || "Community"))).sort((a, b) => a.localeCompare(b)),
    [polls],
  );
  const visiblePolls = useMemo(() => {
    const now = Date.now();
    const recentCutoff = now - 7 * 24 * 60 * 60 * 1000;
    return polls
      .filter((poll) => categoryFilter === "all" || (poll.category || "Community") === categoryFilter)
      .filter((poll) => {
        if (pollFilter === "voted") return poll.hasVoted;
        if (pollFilter === "not-voted") return !poll.hasVoted;
        if (pollFilter === "new") {
          const created = poll.createdAt || poll.created_at || poll.startsAt;
          return !!created && new Date(created).getTime() >= recentCutoff;
        }
        return true;
      })
      .sort((a, b) => {
        if (pollSort === "az") return a.question.localeCompare(b.question);
        if (pollSort === "za") return b.question.localeCompare(a.question);
        const dateA = new Date(a.createdAt || a.created_at || a.startsAt || a.endsAt || 0).getTime();
        const dateB = new Date(b.createdAt || b.created_at || b.startsAt || b.endsAt || 0).getTime();
        return pollSort === "oldest" ? dateA - dateB : dateB - dateA;
      });
  }, [polls, pollFilter, categoryFilter, pollSort]);
  const toggleOption = (poll: Poll, optionId: string) => {
    setSelected((current) => {
      const existing = current[poll.id] ?? [];
      const next = existing.includes(optionId)
        ? existing.filter((id) => id !== optionId)
        : poll.allowMultiple ? [...existing, optionId] : [optionId];
      return { ...current, [poll.id]: next };
    });
  };

  const submitVote = async (poll: Poll) => {
    const optionIds = selected[poll.id] ?? [];
    if (!optionIds.length || submittingPoll) return;
    setSubmittingPoll(poll.id);
    setError("");
    setNotice("");
    try {
      const response = await apiRequest<VoteResponse>(`/user/polls/${encodeURIComponent(poll.id)}/vote`, {
        method: "POST",
        body: JSON.stringify({ optionIds }),
      });
      if (response.success === false) throw new Error(response.message || "Your vote could not be submitted.");
      setSelected((current) => ({ ...current, [poll.id]: [] }));
      setNotice("Your vote has been recorded. Thank you for sharing your feedback.");
      await loadPolls(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to submit your vote.");
    } finally {
      setSubmittingPoll(null);
    }
  };

  return (
    <section className="dashboard-module-page dashboard-module-polls-voting" data-dashboard-page="Polls & Voting">
      <div className="polls-voting-shell">
        <header className="polls-voting-header">
          <div>
            <p className="polls-voting-eyebrow">COMMUNITY / YOUR VOICE</p>
            <h2>Polls &amp; Voting</h2>
            <p>Share your perspective on trading, product ideas and the Trader World community.</p>
          </div>
          <button type="button" className="polls-voting-refresh" onClick={() => void loadPolls(true)} disabled={refreshing || loading}>
            <RefreshCw size={15} className={refreshing ? "is-spinning" : ""} /> Refresh
          </button>
        </header>

        <div className="polls-voting-summary">
          <div><span className="polls-voting-summary-icon"><Vote size={17} /></span><span><strong>{activeCount}</strong><small>Active {activeCount === 1 ? "poll" : "polls"}</small></span></div>
          <span className="polls-voting-summary-note">One account · One ballot per poll</span>
        </div>

        {error && <div className="polls-voting-message is-error" role="alert"><AlertCircle size={17} /> {error}</div>}
        {notice && <div className="polls-voting-message is-success" role="status"><CheckCircle2 size={17} /> {notice}</div>}

        {loading ? (
          <div className="polls-voting-state"><span className="polls-voting-spinner" /><strong>Loading community polls</strong><p>Checking for active questions…</p></div>
        ) : polls.length ? (
          <>
            <div className="polls-voting-discover">
              <div className="polls-voting-discover-heading">
                <div>
                  <p className="polls-voting-eyebrow">DISCOVER POLLS</p>
                  <h3>Explore polls <span>{visiblePolls.length} available</span></h3>
                </div>
                <div className="polls-voting-carousel-controls">
                  <button type="button" onClick={() => pollRailRef.current?.scrollBy({ left: -pollRailRef.current.clientWidth, behavior: "smooth" })} aria-label="Previous polls">‹</button>
                  <button type="button" onClick={() => pollRailRef.current?.scrollBy({ left: pollRailRef.current.clientWidth, behavior: "smooth" })} aria-label="Next polls">›</button>
                </div>
              </div>
              <div className="polls-voting-filters">
                <label><span>Show</span><select value={pollFilter} onChange={(event) => setPollFilter(event.target.value)}>
                  <option value="all">All polls</option><option value="new">New</option><option value="not-voted">Not voted</option><option value="voted">Voted</option>
                </select></label>
                <label><span>Category</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                  <option value="all">All categories</option>{pollCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                </select></label>
                <label><span>Sort</span><select value={pollSort} onChange={(event) => setPollSort(event.target.value)}>
                  <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="az">A–Z</option><option value="za">Z–A</option>
                </select></label>
              </div>
              {visiblePolls.length ? (
                <div className="polls-voting-rail" ref={pollRailRef}>
                  {visiblePolls.map((poll) => {
                    const created = poll.createdAt || poll.created_at || poll.startsAt;
                    const isNew = !!created && Date.now() - new Date(created).getTime() <= 7 * 24 * 60 * 60 * 1000;
                    return (
                      <div className={`polls-voting-rail-item${isNew ? " has-new-badge" : ""}`} key={poll.id}>
                        {isNew && <span className="poll-vote-new-badge">✦ New</span>}
                        <PollCard
                          poll={poll}
                          selected={selected[poll.id] ?? []}
                          submitting={submittingPoll === poll.id}
                          onToggle={(optionId) => toggleOption(poll, optionId)}
                          onVote={() => void submitVote(poll)}
                          onView={() => setViewPollId(poll.id)}
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="polls-voting-filter-empty">No polls match these filters.</div>
              )}
            </div>
          </>
        ) : (
          <div className="polls-voting-state is-empty">
            <span className="polls-voting-empty-icon"><Vote size={22} /></span>
            <strong>No active polls right now</strong>
            <p>When the team publishes a poll, it will appear here and you can cast your vote.</p>
            <button type="button" className="polls-voting-refresh" onClick={() => void loadPolls(true)} disabled={refreshing}><RefreshCw size={15} /> Check again</button>
          </div>
        )}
      </div>
      {viewPoll && (
        <div className="poll-view-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setViewPollId(null);
        }}>
          <section className="poll-view-modal" role="dialog" aria-modal="true" aria-labelledby="poll-view-modal-title">
            <header className="poll-view-modal-header">
              <div>
                <span className="polls-voting-eyebrow">COMMUNITY POLL</span>
                <h2 id="poll-view-modal-title">Poll details</h2>
                <p>Review the full question and answer options, then cast your vote.</p>
              </div>
              <button type="button" className="poll-view-modal-close" onClick={() => setViewPollId(null)} aria-label="Close poll details">×</button>
            </header>
            <PollCard
              poll={viewPoll}
              selected={selected[viewPoll.id] ?? []}
              submitting={submittingPoll === viewPoll.id}
              onToggle={(optionId) => toggleOption(viewPoll, optionId)}
              onVote={() => void submitVote(viewPoll)}
              onView={() => setViewPollId(null)}
            />
          </section>
        </div>
      )}
      {children}
    </section>
  );
}
