import React, { useEffect, useState } from 'react';
import { Download, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import type { DocumentRecord, MemoryCard, MemorySuggestion, UserProfile } from '../shared/types.ts';
import { LIMITS } from '../shared/validation.ts';

interface SettingsViewProps {
  profile: UserProfile | null;
  memories: MemoryCard[];
  documents: DocumentRecord[];
  suggestions: MemorySuggestion[];
  onSaveProfile: (updates: {
    displayName: string;
    bio: string;
    aiSuggestionsEnabled: boolean;
    storeChatHistory: boolean;
  }) => Promise<void>;
  onDeleteAllData: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

interface SwitchRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function SwitchRow({ id, label, description, checked, onChange }: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-sm font-semibold text-[#0F172A]">{label}</span>
        <span className="block text-xs text-[#64748B] mt-0.5 leading-relaxed">{description}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors duration-200 cursor-pointer ${
          checked
            ? 'bg-[#1D5CE5] border-[#1D5CE5]'
            : 'bg-[#E2E8F0] border-[#CBD5E1]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 mt-[2px] ${
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsView({
  profile,
  memories,
  documents,
  suggestions,
  onSaveProfile,
  onDeleteAllData,
  onSignOut,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [aiSuggestionsEnabled, setAiSuggestionsEnabled] = useState(
    profile?.aiSuggestionsEnabled ?? true
  );
  const [storeChatHistory, setStoreChatHistory] = useState(profile?.storeChatHistory ?? true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setAiSuggestionsEnabled(profile.aiSuggestionsEnabled);
    setStoreChatHistory(profile.storeChatHistory);
  }, [profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveProfile({
        displayName,
        bio,
        aiSuggestionsEnabled,
        storeChatHistory,
      });
      setSavedNotice('Settings saved.');
    } finally {
      setSaving(false);
    }
  }

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: profile
        ? {
            displayName: profile.displayName,
            email: profile.email,
            bio: profile.bio,
          }
        : null,
      memories: memories.map((m) => ({
        title: m.title,
        description: m.description,
        category: m.category,
        tags: m.tags,
        createdAt: m.createdAt?.toISOString() || null,
        updatedAt: m.updatedAt?.toISOString() || null,
      })),
      documents: documents.map((d) => ({
        name: d.name,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        summary: d.summary,
        contentPreview: d.contentPreview,
        createdAt: d.createdAt?.toISOString() || null,
      })),
      suggestions: suggestions.map((s) => ({
        title: s.title,
        description: s.description,
        category: s.category,
        status: s.status,
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `memoir-ai-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleConfirmDeleteAll() {
    if (deleteConfirmText.trim() !== 'DELETE') return;
    setDeleting(true);
    try {
      await onDeleteAllData();
      setDeleteConfirmText('');
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  }

  const initials = (profile?.displayName || profile?.email || 'M').slice(0, 1).toUpperCase();

  return (
    <div className="space-y-7 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#0F172A] tracking-tight mb-1">
          Settings & Privacy
        </h1>
        <p className="text-sm text-[#475569]">
          Manage your profile, control how information is stored, and understand how Memoir AI processes your archive.
        </p>
      </div>

      {/* Ocean Blue Account Banner + Crisp White Archive Footprint */}
      <section className="rounded-3xl overflow-hidden border border-[#E2E8F0] shadow-[0_12px_28px_-20px_rgba(15,23,42,0.16)]">
        <div className="p-6 sm:p-7 memoir-forest-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-13 h-13 rounded-full object-cover border-2 border-white/60 shrink-0"
              />
            ) : (
              <div className="w-13 h-13 rounded-full bg-white text-[#1D5CE5] text-lg font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display text-2xl font-medium text-white truncate">
                {profile?.displayName || 'Your Account'}
              </p>
              <p className="text-xs text-[#DBEAFE] truncate">{profile?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white hover:bg-[#F1F5F9] rounded-xl transition-colors self-start sm:self-auto cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] bg-white">
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-[#64748B]">Memories</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-[#1D5CE5]">
              {memories.length}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-[#64748B]">Documents</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-[#0F766E]">
              {documents.length}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-[#64748B]">Suggestions</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-[#B45309]">
              {suggestions.length}
            </p>
          </div>
        </div>
      </section>

      {/* Profile & Privacy Preferences */}
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E2E8F0] rounded-3xl p-6 space-y-6 shadow-[0_10px_26px_-18px_rgba(15,23,42,0.08)]"
      >
        <h2 className="font-display text-2xl font-medium text-[#0F172A] border-b border-[#E2E8F0] pb-3">
          Profile & preferences
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
              Display name
            </label>
            <input
              id="prof-name"
              type="text"
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#0F172A] mb-1.5">Email</label>
            <input
              type="email"
              value={profile?.email || ''}
              readOnly
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-[#64748B]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="prof-bio" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
            Personal context <span className="text-xs font-normal text-[#64748B]">(optional)</span>
          </label>
          <textarea
            id="prof-bio"
            rows={2}
            maxLength={LIMITS.BIO_MAX}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g., Product designer focused on research tools and writing"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A] placeholder:text-[#94A3B8]"
          />
        </div>

        <div className="pt-4 border-t border-[#E2E8F0] space-y-5">
          <h3 className="text-sm font-semibold text-[#0F172A]">Privacy controls</h3>

          <SwitchRow
            id="switch-ai-suggestions"
            label="Enable AI memory extraction"
            description="Allow pasted notes to be analyzed for candidate memory cards awaiting your approval."
            checked={aiSuggestionsEnabled}
            onChange={setAiSuggestionsEnabled}
          />

          <SwitchRow
            id="switch-chat-history"
            label="Save assistant conversations"
            description="When disabled, conversations live only in your current browser tab and are not written to storage."
            checked={storeChatHistory}
            onChange={setStoreChatHistory}
          />
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#E2E8F0]">
          <span className="text-xs font-semibold text-[#0F766E]">{savedNotice || ''}</span>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] disabled:opacity-60 rounded-xl transition-colors cursor-pointer shadow-sm"
          >
            {saving ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </form>

      {/* How Data Is Processed */}
      <section className="bg-[#EDF3FF] border border-[#C7DBFF] rounded-3xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#163E96]">
          <ShieldCheck className="w-5 h-5 text-[#1D5CE5]" />
          <h2 className="font-display text-xl font-medium text-[#0F172A]">
            How your information is processed
          </h2>
        </div>
        <ul className="text-sm text-[#334155] space-y-2 leading-relaxed list-disc pl-5">
          <li>
            Your saved memories, uploaded document text, suggestions, and conversations are isolated strictly to your authenticated account inside cloud storage.
          </li>
          <li>
            When you ask a question or run Smart Search, only the relevant excerpts are forwarded through our backend server to the AI model to rank results and compose a cited answer.
          </li>
          <li>
            Requests sent to the AI assistant use stateless processing (not retained as long-term server sessions). API credentials stay exclusively on the server.
          </li>
          <li>
            When you paste notes for extraction, Memoir AI checks for passwords, tokens, and private IDs, redacts them from drafts, and waits for your explicit approval before saving.
          </li>
        </ul>
      </section>

      {/* Data Management & Delete All */}
      <section className="bg-white border border-[#E2E8F0] rounded-3xl p-6 space-y-5 shadow-[0_10px_26px_-18px_rgba(15,23,42,0.08)]">
        <h2 className="font-display text-2xl font-medium text-[#0F172A]">Data management</h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">Export your archive</p>
            <p className="text-xs text-[#64748B] tabular-nums">
              Download {memories.length} memories, {documents.length} document summaries, and{' '}
              {suggestions.length} suggestions as JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#9F1239]">Delete all saved information</p>
              <p className="text-xs text-[#64748B]">
                Permanently removes every memory card, uploaded document, extracted section, suggestion, and conversation.
              </p>
            </div>
            {!showDeleteConfirm && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#BE123C] bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete all data
              </button>
            )}
          </div>

          {showDeleteConfirm && (
            <div className="p-4 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] space-y-3">
              <p className="text-sm text-[#9F1239]">
                Type <strong>DELETE</strong> to permanently erase all saved information from your Memoir AI archive.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  className="flex-1 px-3 py-2 text-sm bg-white border border-[#FDA4AF] rounded-xl focus:outline-none focus:border-[#BE123C] text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteConfirmText('');
                  }}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#CBD5E1] rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting || deleteConfirmText.trim() !== 'DELETE'}
                  onClick={() => void handleConfirmDeleteAll()}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] disabled:opacity-50 rounded-xl cursor-pointer"
                >
                  {deleting ? 'Deleting…' : 'Confirm delete'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
