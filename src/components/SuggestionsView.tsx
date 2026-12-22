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
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#344C3B] tracking-tight">
          Extract & Suggest
        </h1>
        <p className="text-sm text-[#57524C]">
          Paste meeting notes, drafts, or ideas. Memoir AI highlights what may be worth keeping—nothing is saved until you approve it.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1">
          <span className="font-medium text-[#333632]">
            <span className="font-mono font-semibold text-[#344C3B]">01</span> Paste notes
          </span>
          <span className="text-[#A99B8C]" aria-hidden="true">·</span>
          <span className="font-medium text-[#333632]">
            <span className="font-mono font-semibold text-[#4E634B]">02</span> Review drafts
          </span>
          <span className="text-[#A99B8C]" aria-hidden="true">·</span>
          <span className="font-medium text-[#333632]">
            <span className="font-mono font-semibold text-[#854B45]">03</span> Save approved cards
          </span>
        </div>
      </div>

      {!aiSuggestionsEnabled && (
        <div className="p-4 rounded-2xl bg-[#F1DFDA] border border-[#D5A6A1]/65 text-sm text-[#6E3B36]">
          AI memory extraction is currently disabled in your privacy settings. You can still review existing pending suggestions below or re-enable extraction in Settings.
        </div>
      )}

      {/* Note Submission Form — Soft Cream Studio */}
      <form
        onSubmit={handleAnalyze}
        className="bg-[#F3EEE7] border border-[#A99B8C]/42 rounded-3xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <label htmlFor="raw-notes" className="text-sm font-semibold text-[#344C3B]">
            Paste notes or text to analyze
          </label>
          <span className="text-xs font-mono tabular-nums text-[#6B5F52]">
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
          className="w-full px-4 py-3.5 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 focus:border-[#344C3B] text-[#333632] placeholder:text-[#6B5F52] leading-relaxed resize-y disabled:opacity-60"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#6B5F52]">
            Sensitive credentials, API keys, and private IDs are flagged and redacted before review.
          </p>
          <button
            type="submit"
            disabled={!aiSuggestionsEnabled || analyzing || notes.trim().length < 10}
            className="px-5 py-2.5 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer self-end sm:self-auto shadow-sm"
          >
            {analyzing ? 'Analyzing notes…' : 'Suggest memories'}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#F1DFDA] border border-[#D5A6A1] text-sm text-[#6E3B36]">
            {error}
          </div>
        )}
        {infoMessage && (
          <div className="p-3 rounded-xl memoir-sage-surface border border-[#879B83]/45 text-sm text-[#344C3B] font-medium">
            {infoMessage}
          </div>
        )}
      </form>

      {/* Pending Review Queue */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-2xl font-medium text-[#344C3B]">
              Awaiting review
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#854B45] font-semibold">
              {pending.length} pending
            </span>
          </div>

          {safePending.length > 1 && (
            <button
              type="button"
              disabled={approvingAll}
              onClick={() => void handleApproveAllSafe()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#344C3B] bg-[#DCE5D9] hover:bg-[#C9D7C5] border border-[#879B83]/40 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              {approvingAll ? 'Saving…' : `Approve all safe (${safePending.length})`}
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-32 bg-[#F3EEE7] rounded-2xl animate-pulse" />
        ) : pending.length === 0 ? (
          <div className="memoir-blush-surface border border-[#D5A6A1]/50 rounded-2xl p-8 text-center">
            <p className="text-sm text-[#6E3B36]">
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
                      ? 'bg-[#F7ECE8] border-[#D5A6A1]'
                      : 'bg-[#E7EDE5]/75 border-[#879B83]/45'
                  }`}
                >
                  {sug.containsSensitiveInfo && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#F1DFDA] border border-[#D5A6A1] text-xs text-[#6E3B36]">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#854B45]" />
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
                        className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:border-[#344C3B]"
                      />
                      <textarea
                        rows={4}
                        maxLength={LIMITS.SUGGESTION_DESC_MAX}
                        value={draftDesc}
                        onChange={(e) => setDraftDesc(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:border-[#344C3B]"
                      />
                      <div className="grid sm:grid-cols-2 gap-3">
                        <select
                          value={draftCategory}
                          onChange={(e) => setDraftCategory(e.target.value as MemoryCategory)}
                          className="px-3 py-2 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl"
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
                          className="px-3 py-2 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-[#57524C] hover:bg-[#FAF8F4]/70 rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void saveEdit(sug.id)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-lg cursor-pointer"
                        >
                          Save edits
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#6B5F52] mb-1">
                          <span
                            className={`font-semibold ${
                              sug.containsSensitiveInfo ? 'text-[#854B45]' : 'text-[#344C3B]'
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
                        <h3 className="text-base font-semibold text-[#333632] mb-1.5">
                          {sug.title}
                        </h3>
                        <p className="text-sm text-[#4A443D] leading-relaxed whitespace-pre-wrap">
                          {sug.description}
                        </p>
                      </div>

                      {sug.reason && (
                        <p
                          className={`text-xs text-[#57524C] pt-3 border-t ${
                            sug.containsSensitiveInfo
                              ? 'border-[#D5A6A1]/40'
                              : 'border-[#879B83]/28'
                          }`}
                        >
                          <span className="font-semibold text-[#344C3B]">Why save this:</span>{' '}
                          {sug.reason}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startEdit(sug)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333632] bg-[#FAF8F4]/75 hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#854B45] hover:bg-[#F1DFDA] rounded-lg transition-colors cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 text-[#F1DFDA]" />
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
          <h2 className="text-xs font-semibold tracking-wide text-[#6B5F52]">Recently reviewed</h2>
          <div className="divide-y divide-[#A99B8C]/25 bg-[#F3EEE7] border border-[#A99B8C]/38 rounded-2xl overflow-hidden">
            {reviewed.map((sug) => (
              <div
                key={sug.id}
                className="px-4 py-3 flex items-center justify-between gap-4 text-sm"
              >
                <span className="text-[#333632] font-medium truncate">{sug.title}</span>
                <span
                  className={`text-xs font-semibold capitalize whitespace-nowrap shrink-0 tabular-nums ${
                    sug.status === 'approved' ? 'text-[#4E634B]' : 'text-[#854B45]'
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
