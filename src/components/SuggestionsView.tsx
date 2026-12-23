import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCheck, Pencil, X } from 'lucide-react';
import {
  MEMORY_CATEGORIES,
  type MemoryCategory,
  type MemorySuggestion,
} from '../shared/types.ts';
import { extractMemorySuggestions } from '../lib/api.ts';
import { formatRelativeDate, LIMITS, sanitizeTags } from '../shared/validation.ts';

interface SuggestionsViewProps {
  suggestions: MemorySuggestion[];
  aiSuggestionsEnabled: boolean;
  loading: boolean;
  onSaveExtracted: (
    sourceNote: string,
    items: Awaited<ReturnType<typeof extractMemorySuggestions>>['suggestions']
  ) => Promise<void>;
  onApprove: (suggestion: MemorySuggestion) => Promise<void>;
  onDismiss: (suggestion: MemorySuggestion) => Promise<void>;
  onUpdateDraft: (
    suggestionId: string,
    updates: { title: string; description: string; category: MemoryCategory; tags: string[] }
  ) => Promise<void>;
}

export function SuggestionsView({
  suggestions,
  aiSuggestionsEnabled,
  loading,
  onSaveExtracted,
  onApprove,
  onDismiss,
  onUpdateDraft,
}: SuggestionsViewProps) {
  const [notes, setNotes] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftCategory, setDraftCategory] = useState<MemoryCategory>('Personal');
  const [draftTags, setDraftTags] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const pending = suggestions.filter((s) => s.status === 'pending');
  const safePending = pending.filter((s) => !s.containsSensitiveInfo);
  const reviewed = suggestions.filter((s) => s.status !== 'pending').slice(0, 8);

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = notes.trim();
    if (trimmed.length < 10) {
      setError('Please enter at least 10 characters of notes to analyze.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    setInfoMessage(null);
    try {
      const { suggestions: extracted } = await extractMemorySuggestions(trimmed);
      if (extracted.length === 0) {
        setInfoMessage('No distinct memorable facts or decisions were found in that note.');
        return;
      }
      await onSaveExtracted(trimmed, extracted);
      setNotes('');
      setInfoMessage(
        `Found ${extracted.length} candidate ${extracted.length === 1 ? 'memory' : 'memories'} ready for your review.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze notes.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleApproveAllSafe() {
    if (safePending.length === 0 || approvingAll) return;
    setApprovingAll(true);
    setError(null);
    try {
      for (const item of safePending) {
        await onApprove(item);
      }
      setInfoMessage(
        `Saved ${safePending.length} approved ${safePending.length === 1 ? 'memory' : 'memories'}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save all suggestions.');
    } finally {
      setApprovingAll(false);
    }
  }

  function startEdit(s: MemorySuggestion) {
    setEditingId(s.id);
    setDraftTitle(s.title);
    setDraftDesc(s.description);
    setDraftCategory(s.category);
    setDraftTags(s.tags.join(', '));
  }

  async function saveEdit(suggestionId: string) {
    setBusyId(suggestionId);
    try {
      await onUpdateDraft(suggestionId, {
        title: draftTitle,
        description: draftDesc,
        category: draftCategory,
        tags: sanitizeTags(draftTags),
      });
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2.5">
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#0F172A] tracking-tight">
          Extract & Suggest
        </h1>
        <p className="text-sm text-[#475569]">
          Paste meeting notes, drafts, or ideas. Memoir AI highlights what may be worth keeping—nothing is saved until you approve it.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1">
          <span className="font-medium text-[#334155]">
            <span className="font-mono font-bold text-[#1D5CE5]">01</span> Paste notes
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
          <span className="font-medium text-[#334155]">
            <span className="font-mono font-bold text-[#0F766E]">02</span> Review drafts
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
          <span className="font-medium text-[#334155]">
            <span className="font-mono font-bold text-[#B45309]">03</span> Save approved cards
          </span>
        </div>
      </div>

      {!aiSuggestionsEnabled && (
        <div className="p-4 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-sm text-[#92400E]">
          AI memory extraction is currently disabled in your privacy settings. You can still review existing pending suggestions below or re-enable extraction in Settings.
        </div>
      )}

      {/* Note Submission Form */}
      <form
        onSubmit={handleAnalyze}
        className="bg-white border border-[#E2E8F0] rounded-3xl p-6 space-y-4 shadow-[0_10px_26px_-18px_rgba(15,23,42,0.1)]"
      >
        <div className="flex items-center justify-between">
          <label htmlFor="raw-notes" className="text-sm font-semibold text-[#0F172A]">
            Paste notes or text to analyze
          </label>
          <span className="text-xs font-mono tabular-nums text-[#64748B] font-medium">
            {notes.length} / 16000
          </span>
        </div>
        <textarea
          id="raw-notes"
          rows={6}
          maxLength={16000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={!aiSuggestionsEnabled || analyzing}
          placeholder="Example: Team sync notes — decided to ship beta on March 14, keep onboarding under 3 steps, and follow up with Clara on legal review..."
          className="w-full px-4 py-3.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A] placeholder:text-[#94A3B8] leading-relaxed resize-y disabled:opacity-60"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#64748B]">
            Sensitive credentials, API keys, and private IDs are flagged and redacted before review.
          </p>
          <button
            type="submit"
            disabled={!aiSuggestionsEnabled || analyzing || notes.trim().length < 10}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer self-end sm:self-auto shadow-sm"
          >
            {analyzing ? 'Analyzing notes…' : 'Suggest memories'}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-sm text-[#9F1239]">
            {error}
          </div>
        )}
        {infoMessage && (
          <div className="p-3 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] text-sm text-[#0F766E] font-medium">
            {infoMessage}
          </div>
        )}
      </form>

      {/* Pending Review Queue */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-2xl font-medium text-[#0F172A]">
              Awaiting review
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#1D5CE5] font-semibold">
              {pending.length} pending
            </span>
          </div>

          {safePending.length > 1 && (
            <button
              type="button"
              disabled={approvingAll}
              onClick={() => void handleApproveAllSafe()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#163E96] bg-[#EDF3FF] hover:bg-[#DBEAFE] border border-[#C7DBFF] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              {approvingAll ? 'Saving…' : `Approve all safe (${safePending.length})`}
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-32 bg-[#E2E8F0]/60 rounded-2xl animate-pulse" />
        ) : pending.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
            <p className="text-sm text-[#475569]">
              No pending suggestions right now. Paste any text above to extract candidate memory cards.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pending.map((sug) => {
              const isEditing = editingId === sug.id;
              const isBusy = busyId === sug.id || approvingAll;
              return (
                <article
                  key={sug.id}
                  className={`border rounded-2xl p-6 space-y-4 ${
                    sug.containsSensitiveInfo
                      ? 'bg-[#FFFBEB] border-[#FDE68A]'
                      : 'bg-white border-[#E2E8F0]'
                  }`}
                >
                  {sug.containsSensitiveInfo && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-xs text-[#92400E]">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                      <div>
                        <strong className="font-semibold">Sensitive information detected.</strong>{' '}
                        {sug.sensitivityNote ||
                          'Review carefully and ensure secrets remain redacted before saving.'}
                      </div>
                    </div>
                  )}

                  {isEditing ? (
                    <div className="space-y-3">
                      <input
                        type="text"
                        maxLength={LIMITS.MEMORY_TITLE_MAX}
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A]"
                      />
                      <textarea
                        rows={4}
                        maxLength={LIMITS.SUGGESTION_DESC_MAX}
                        value={draftDesc}
                        onChange={(e) => setDraftDesc(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A]"
                      />
                      <div className="grid sm:grid-cols-2 gap-3">
                        <select
                          value={draftCategory}
                          onChange={(e) => setDraftCategory(e.target.value as MemoryCategory)}
                          className="px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl text-[#0F172A]"
                        >
                          {MEMORY_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c === 'Important' ? 'Important information' : c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={draftTags}
                          onChange={(e) => setDraftTags(e.target.value)}
                          placeholder="Tags (comma-separated)"
                          className="px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl text-[#0F172A]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void saveEdit(sug.id)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] rounded-lg cursor-pointer"
                        >
                          Save edits
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#64748B] mb-1">
                          <span
                            className={`font-semibold ${
                              sug.containsSensitiveInfo ? 'text-[#B45309]' : 'text-[#1D5CE5]'
                            }`}
                          >
                            {sug.category === 'Important' ? 'Important information' : sug.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatRelativeDate(sug.createdAt)}</span>
                          {sug.tags.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{sug.tags.join(', ')}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-[#0F172A] mb-1.5">
                          {sug.title}
                        </h3>
                        <p className="text-sm text-[#475569] leading-relaxed whitespace-pre-wrap">
                          {sug.description}
                        </p>
                      </div>

                      {sug.reason && (
                        <p
                          className={`text-xs text-[#475569] pt-3 border-t ${
                            sug.containsSensitiveInfo
                              ? 'border-[#FDE68A]'
                              : 'border-[#E2E8F0]'
                          }`}
                        >
                          <span className="font-semibold text-[#0F172A]">Why save this:</span>{' '}
                          {sug.reason}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startEdit(sug)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#334155] bg-white hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer border border-[#CBD5E1]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyId(sug.id);
                            try {
                              await onDismiss(sug);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] rounded-lg transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Dismiss
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyId(sug.id);
                            try {
                              await onApprove(sug);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] disabled:opacity-60 rounded-lg transition-colors cursor-pointer shadow-sm"
                        >
                          <Check className="w-3.5 h-3.5 text-[#BFDBFE]" />
                          Approve & save
                        </button>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Reviewed History */}
      {reviewed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold tracking-wide text-[#64748B]">Recently reviewed</h2>
          <div className="divide-y divide-[#E2E8F0] bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            {reviewed.map((sug) => (
              <div
                key={sug.id}
                className="px-4 py-3 flex items-center justify-between gap-4 text-sm"
              >
                <span className="text-[#0F172A] font-medium truncate">{sug.title}</span>
                <span
                  className={`text-xs font-semibold capitalize whitespace-nowrap shrink-0 tabular-nums ${
                    sug.status === 'approved' ? 'text-[#0F766E]' : 'text-[#64748B]'
                  }`}
                >
                  {sug.status} · {formatRelativeDate(sug.updatedAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
