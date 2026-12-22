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
        <span className="block text-sm font-semibold text-[#333632]">{label}</span>
        <span className="block text-xs text-[#57524C] mt-0.5 leading-relaxed">{description}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors duration-200 cursor-pointer ${
          checked
            ? 'bg-[#344C3B] border-[#344C3B]'
            : 'bg-[#E2DAD0] border-[#A99B8C]/60'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full shadow-sm transition-transform duration-200 mt-[2px] ${
            checked
              ? 'translate-x-[22px] bg-[#F1DFDA]'
              : 'translate-x-[2px] bg-[#FAF8F4]'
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
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#344C3B] tracking-tight mb-1">
          Settings & Privacy
        </h1>
        <p className="text-sm text-[#57524C]">
          Manage your profile, control how information is stored, and understand how Memoir AI processes your archive.
        </p>
      </div>

      {/* Deep Forest Account Banner + Archive Footprint */}
      <section className="rounded-3xl overflow-hidden border border-[#26392C] shadow-[0_18px_40px_-26px_rgba(38,57,44,0.5)]">
        <div className="p-6 sm:p-7 memoir-forest-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-13 h-13 rounded-full object-cover border-2 border-[#D5A6A1]/70 shrink-0"
              />
            ) : (
              <div className="w-13 h-13 rounded-full bg-[#F1DFDA] text-[#344C3B] text-lg font-semibold flex items-center justify-center shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display text-2xl font-medium text-[#FAF8F4] truncate">
                {profile?.displayName || 'Your Account'}
              </p>
              <p className="text-xs text-[#DCE5D9] truncate">{profile?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#344C3B] bg-[#F1DFDA] hover:bg-[#D5A6A1] rounded-xl transition-colors self-start sm:self-auto cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#A99B8C]/30 bg-[#F3EEE7]">
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium text-[#6B5F52]">Memories</p>
            <p className="font-mono tabular-nums text-xl font-medium text-[#344C3B]">
              {memories.length}
            </p>
          </div>
          <div className="px-5 py-4 bg-[#E7EDE5]">
            <p className="text-[11px] font-medium text-[#4E634B]">Documents</p>
            <p className="font-mono tabular-nums text-xl font-medium text-[#344C3B]">
              {documents.length}
            </p>
          </div>
          <div className="px-5 py-4 bg-[#F1DFDA]">
            <p className="text-[11px] font-medium text-[#854B45]">Suggestions</p>
            <p className="font-mono tabular-nums text-xl font-medium text-[#6E3B36]">
              {suggestions.length}
            </p>
          </div>
        </div>
      </section>

      {/* Profile & Privacy Preferences */}
      <form
        onSubmit={handleSave}
        className="bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-3xl p-6 space-y-6"
      >
        <h2 className="font-display text-2xl font-medium text-[#344C3B] border-b border-[#A99B8C]/30 pb-3">
          Profile & preferences
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-sm font-semibold text-[#344C3B] mb-1.5">
              Display name
            </label>
            <input
              id="prof-name"
              type="text"
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 focus:border-[#344C3B]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#344C3B] mb-1.5">Email</label>
            <input
              type="email"
              value={profile?.email || ''}
              readOnly
              className="w-full px-3.5 py-2.5 text-sm bg-[#EAE3DA] border border-[#A99B8C]/40 rounded-xl text-[#57524C]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="prof-bio" className="block text-sm font-semibold text-[#344C3B] mb-1.5">
            Personal context <span className="text-xs font-normal text-[#6B5F52]">(optional)</span>
          </label>
          <textarea
            id="prof-bio"
            rows={2}
            maxLength={LIMITS.BIO_MAX}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g., Product designer focused on research tools and writing"
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 focus:border-[#344C3B]"
          />
        </div>

        <div className="pt-4 border-t border-[#A99B8C]/30 space-y-5">
          <h3 className="text-sm font-semibold text-[#344C3B]">Privacy controls</h3>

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

        <div className="flex items-center justify-between pt-3 border-t border-[#A99B8C]/30">
          <span className="text-xs font-semibold text-[#4E634B]">{savedNotice || ''}</span>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </form>

      {/* How Data Is Processed — Sage Mist Panel */}
      <section className="memoir-sage-surface border border-[#879B83]/45 rounded-3xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#344C3B]">
          <ShieldCheck className="w-5 h-5" />
          <h2 className="font-display text-xl font-medium text-[#344C3B]">
            How your information is processed
          </h2>
        </div>
        <ul className="text-sm text-[#333632] space-y-2 leading-relaxed list-disc pl-5">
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
      <section className="bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-3xl p-6 space-y-5">
        <h2 className="font-display text-2xl font-medium text-[#344C3B]">Data management</h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#A99B8C]/30">
          <div>
            <p className="text-sm font-semibold text-[#333632]">Export your archive</p>
            <p className="text-xs text-[#57524C] tabular-nums">
              Download {memories.length} memories, {documents.length} document summaries, and{' '}
              {suggestions.length} suggestions as JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#344C3B] bg-[#FAF8F4] hover:bg-[#E7EDE5] border border-[#879B83]/45 rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#6E3B36]">Delete all saved information</p>
              <p className="text-xs text-[#57524C]">
                Permanently removes every memory card, uploaded document, extracted section, suggestion, and conversation.
              </p>
            </div>
            {!showDeleteConfirm && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#6E3B36] bg-[#F1DFDA] hover:bg-[#E8CEC7] border border-[#D5A6A1] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete all data
              </button>
            )}
          </div>

          {showDeleteConfirm && (
            <div className="p-4 rounded-2xl bg-[#F1DFDA] border border-[#D5A6A1] space-y-3">
              <p className="text-sm text-[#6E3B36]">
                Type <strong>DELETE</strong> to permanently erase all saved information from your Memoir AI archive.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  className="flex-1 px-3 py-2 text-sm bg-[#FAF8F4] border border-[#D5A6A1] rounded-xl focus:outline-none text-[#333632]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeleteConfirmText('');
                  }}
                  className="px-4 py-2 text-sm font-medium text-[#333632] bg-[#FAF8F4] border border-[#A99B8C]/40 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting || deleteConfirmText.trim() !== 'DELETE'}
                  onClick={() => void handleConfirmDeleteAll()}
                  className="px-4 py-2 text-sm font-semibold text-[#FAF8F4] bg-[#854B45] hover:bg-[#6E3B36] disabled:opacity-50 rounded-xl cursor-pointer"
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
