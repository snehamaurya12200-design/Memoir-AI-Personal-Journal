import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Lightbulb,
  Plus,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  MEMORY_CATEGORIES,
  type DocumentRecord,
  type MemoryCard,
  type MemoryCategory,
  type MemorySuggestion,
  type NavView,
  type UserProfile,
} from '../shared/types.ts';
import { formatBytes, formatRelativeDate } from '../shared/validation.ts';

interface DashboardViewProps {
  profile: UserProfile | null;
  memories: MemoryCard[];
  documents: DocumentRecord[];
  suggestions: MemorySuggestion[];
  loading: boolean;
  onNavigate: (view: NavView) => void;
  onNewMemory: () => void;
  onSelectMemory: (memory: MemoryCard) => void;
  onQuickAsk: (question: string) => void;
}

const ACCENT_IMAGE = '/src/assets/images/memoir_dashboard_accent_1797945542631.jpg';

const CATEGORY_BAR_COLORS: Record<MemoryCategory, string> = {
  Work: 'bg-[#344C3B]',
  Projects: 'bg-[#5E7659]',
  Education: 'bg-[#879B83]',
  Personal: 'bg-[#D5A6A1]',
  Ideas: 'bg-[#B97D77]',
  Important: 'bg-[#A99B8C]',
};

const CATEGORY_LABEL_COLORS: Record<MemoryCategory, string> = {
  Work: 'text-[#344C3B]',
  Projects: 'text-[#4E634B]',
  Education: 'text-[#4E634B]',
  Personal: 'text-[#854B45]',
  Ideas: 'text-[#854B45]',
  Important: 'text-[#6B5F52]',
};

export function DashboardView({
  profile,
  memories,
  documents,
  suggestions,
  loading,
  onNavigate,
  onNewMemory,
  onSelectMemory,
  onQuickAsk,
}: DashboardViewProps) {
  const [quickPrompt, setQuickPrompt] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const firstName = (profile?.displayName || 'there').split(' ')[0];
  const pendingSuggestions = suggestions.filter((s) => s.status === 'pending').length;

  const activeCategories = useMemo(() => {
    const set = new Set(memories.map((m) => m.category));
    return set.size;
  }, [memories]);

  const categoryDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of memories) {
      counts.set(m.category, (counts.get(m.category) || 0) + 1);
    }
    const maxCount = Math.max(1, ...Array.from(counts.values()));
    return MEMORY_CATEGORIES.map((cat) => {
      const count = counts.get(cat) || 0;
      return {
        category: cat,
        label: cat === 'Important' ? 'Important info' : cat,
        count,
        widthPct: count > 0 ? Math.max(8, Math.round((count / maxCount) * 100)) : 0,
      };
    }).sort((a, b) => b.count - a.count);
  }, [memories]);

  const recentMemories = useMemo(() => {
    return [...memories]
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0))
      .slice(0, 4);
  }, [memories]);

  const suggestedMemories = useMemo(() => {
    const recentIds = new Set(recentMemories.slice(0, 2).map((m) => m.id));
    const candidates = memories.filter((m) => !recentIds.has(m.id));
    const pool = candidates.length >= 2 ? candidates : memories;
    const seenCats = new Set<string>();
    const picked: MemoryCard[] = [];
    for (const mem of pool) {
      if (!seenCats.has(mem.category)) {
        seenCats.add(mem.category);
        picked.push(mem);
      }
      if (picked.length === 3) break;
    }
    if (picked.length < 3) {
      for (const mem of pool) {
        if (!picked.some((p) => p.id === mem.id)) picked.push(mem);
        if (picked.length === 3) break;
      }
    }
    return picked;
  }, [memories, recentMemories]);

  const recentDocuments = useMemo(() => documents.slice(0, 3), [documents]);

  function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = quickPrompt.trim();
    if (!q) {
      onNavigate('assistant');
      return;
    }
    setQuickPrompt('');
    onQuickAsk(q);
  }

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  return (
    <div className="space-y-7">
      {/* Signature Deep Forest Welcome Hero */}
      <section className="relative overflow-hidden rounded-3xl memoir-forest-surface text-[#FAF8F4] shadow-[0_22px_50px_-28px_rgba(38,57,44,0.65)]">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-7 sm:p-10 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wide text-[#D5A6A1] mb-2.5 tabular-nums">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <h1 className="font-display text-3xl sm:text-[42px] font-medium text-[#FAF8F4] tracking-tight leading-[1.12] mb-3">
              {greeting}, {firstName}.
            </h1>
            <p className="text-sm sm:text-[15px] text-[#DCE5D9] max-w-xl mb-7 leading-relaxed">
              Your mind is for thinking. Ask anything across your saved notes and uploaded documents, or tuck something new into your journal.
            </p>

            <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#4E634B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Ask your memory assistant anything…"
                  className="w-full pl-10 pr-4 py-3 text-sm bg-[#FAF8F4] border border-[#FAF8F4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#D5A6A1] text-[#333632] placeholder:text-[#6B5F52] shadow-sm transition-all"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#344C3B] bg-[#F1DFDA] hover:bg-[#D5A6A1] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-[#FAF8F4]"
              >
                <Sparkles className="w-4 h-4" />
                Ask AI
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Quick Action Links */}
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#DCE5D9]">
              <button
                type="button"
                onClick={onNewMemory}
                className="inline-flex items-center gap-1.5 hover:text-[#FAF8F4] font-medium transition-colors cursor-pointer focus-visible:outline-[#F1DFDA]"
              >
                <Plus className="w-3.5 h-3.5 text-[#D5A6A1]" />
                New memory
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-1.5 hover:text-[#FAF8F4] font-medium transition-colors cursor-pointer focus-visible:outline-[#F1DFDA]"
              >
                <Upload className="w-3.5 h-3.5 text-[#879B83]" />
                Upload file
              </button>
              <button
                type="button"
                onClick={() => onNavigate('suggestions')}
                className="inline-flex items-center gap-1.5 hover:text-[#FAF8F4] font-medium transition-colors cursor-pointer focus-visible:outline-[#F1DFDA]"
              >
                <Lightbulb className="w-3.5 h-3.5 text-[#F1DFDA]" />
                Extract notes
              </button>
            </div>
          </div>

          <div className="hidden lg:block lg:col-span-4 relative overflow-hidden bg-[#26392C]">
            {!imgFailed ? (
              <>
                <img
                  src={ACCENT_IMAGE}
                  alt="Stack of ivory archival index cards and linen notebooks"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover opacity-85"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#344C3B] via-[#344C3B]/35 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#344C3B]/55 via-transparent to-[#D5A6A1]/18 pointer-events-none"
                  aria-hidden="true"
                />
              </>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#344C3B] via-[#4E634B] to-[#879B83]/60" />
            )}
          </div>
        </div>
      </section>

      {/* Distinct Tonal KPI Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('memories')}
          className="text-left p-5 rounded-2xl bg-[#F3EEE7] hover:bg-[#EAE2D7] border border-[#A99B8C]/35 transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#57524C]">Saved memories</span>
            <BookOpen className="w-4 h-4 text-[#344C3B] opacity-75 group-hover:opacity-100 transition-opacity" />
          </div>
          {loading ? (
            <div className="h-8 w-14 bg-[#E5DDD2] rounded animate-pulse" />
          ) : (
            <p className="font-mono tabular-nums text-3xl font-medium text-[#344C3B]">
              {memories.length}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('documents')}
          className="text-left p-5 rounded-2xl memoir-sage-surface hover:brightness-[0.98] border border-[#879B83]/40 transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#3E523C]">Uploaded documents</span>
            <FileText className="w-4 h-4 text-[#344C3B] opacity-75 group-hover:opacity-100 transition-opacity" />
          </div>
          {loading ? (
            <div className="h-8 w-14 bg-[#D4E0D1] rounded animate-pulse" />
          ) : (
            <p className="font-mono tabular-nums text-3xl font-medium text-[#344C3B]">
              {documents.length}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('memories')}
          className="text-left p-5 rounded-2xl bg-[#EAE3DA] hover:bg-[#E1D8CC] border border-[#A99B8C]/42 transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#5A5045]">Active categories</span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#A99B8C]" aria-hidden="true" />
          </div>
          {loading ? (
            <div className="h-8 w-14 bg-[#D8CFC3] rounded animate-pulse" />
          ) : (
            <p className="font-mono tabular-nums text-3xl font-medium text-[#333632]">
              {activeCategories}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('suggestions')}
          className="text-left p-5 rounded-2xl memoir-blush-surface hover:brightness-[0.98] border border-[#D5A6A1]/60 transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#6E3B36]">Pending suggestions</span>
            <Lightbulb className="w-4 h-4 text-[#854B45]" />
          </div>
          {loading ? (
            <div className="h-8 w-14 bg-[#E6CFC8] rounded animate-pulse" />
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-mono tabular-nums text-3xl font-medium text-[#6E3B36]">
                {pendingSuggestions}
              </p>
              <span className="text-xs font-semibold text-[#854B45] group-hover:translate-x-0.5 transition-transform">
                {pendingSuggestions > 0 ? 'Review →' : 'Clear'}
              </span>
            </div>
          )}
        </button>
      </section>

      {/* Main Editorial Split */}
      <div className="grid lg:grid-cols-12 gap-7 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-7">
          {/* Recently Added Ledger */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#344C3B]">
                Recently added
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('memories')}
                className="text-xs font-semibold text-[#4E634B] hover:text-[#344C3B] transition-colors cursor-pointer"
              >
                View all memories →
              </button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-24 bg-[#F3EEE7] border border-[#A99B8C]/30 rounded-2xl animate-pulse"
                  />
                ))}
              </div>
            ) : recentMemories.length === 0 ? (
              <div className="bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-2xl p-9 text-center">
                <p className="font-display text-xl text-[#344C3B] mb-2">
                  Start your knowledge journal
                </p>
                <p className="text-sm text-[#57524C] mb-6 max-w-sm mx-auto leading-relaxed">
                  Save your first memory card or upload a PDF/TXT document so the assistant can answer questions from your own notes.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onNewMemory}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#F1DFDA]" />
                    Create memory
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('documents')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#344C3B] bg-[#E7EDE5] hover:bg-[#DCE5D9] border border-[#879B83]/40 rounded-xl transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Upload document
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#A99B8C]/28 bg-[#F3EEE7]/70 border border-[#A99B8C]/35 rounded-2xl overflow-hidden">
                {recentMemories.map((mem) => (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => onSelectMemory(mem)}
                    className="w-full text-left px-5 py-4 hover:bg-[#FAF8F4] transition-colors cursor-pointer block group"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#6B5F52] mb-1">
                      <span
                        className={`font-semibold ${
                          CATEGORY_LABEL_COLORS[mem.category] || 'text-[#344C3B]'
                        }`}
                      >
                        {mem.category === 'Important' ? 'Important information' : mem.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRelativeDate(mem.createdAt)}</span>
                    </div>
                    <h3 className="text-[15.5px] font-semibold text-[#333632] group-hover:text-[#344C3B] mb-1 truncate">
                      {mem.title}
                    </h3>
                    <p className="text-sm text-[#57524C] line-clamp-2 leading-relaxed">
                      {mem.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Knowledge Distribution in Soft Cream */}
          {memories.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-medium text-[#344C3B]">
                  Knowledge by category
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#6B5F52]">
                  {memories.length} total
                </span>
              </div>
              <div className="bg-[#F3EEE7] border border-[#A99B8C]/38 rounded-2xl p-5 sm:p-6 space-y-4">
                {categoryDistribution.map((row) => (
                  <div key={row.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#333632]">{row.label}</span>
                      <span className="font-mono tabular-nums text-[#6B5F52]">{row.count}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#E5DDD2] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          CATEGORY_BAR_COLORS[row.category]
                        }`}
                        style={{ width: `${row.widthPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Blush Journal Slips & Sage Documents Panel */}
        <div className="lg:col-span-5 space-y-7">
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#344C3B]">
                Worth revisiting
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('suggestions')}
                className="text-xs font-semibold text-[#854B45] hover:text-[#6E3B36] transition-colors cursor-pointer"
              >
                Extract notes →
              </button>
            </div>

            {suggestedMemories.length === 0 ? (
              <div className="memoir-blush-surface border border-[#D5A6A1]/55 rounded-2xl p-5">
                <p className="text-sm text-[#6E3B36] leading-relaxed">
                  As you save notes across categories, Memoir AI gently tucks older insights here so meaningful ideas stay close at hand.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {suggestedMemories.map((mem, idx) => (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => onSelectMemory(mem)}
                    className={`w-full text-left rounded-2xl p-4.5 border transition-all duration-150 cursor-pointer block ${
                      idx === 0
                        ? 'memoir-blush-surface border-[#D5A6A1]/70 hover:border-[#854B45]/50'
                        : 'bg-[#F7ECE8] hover:bg-[#F1DFDA] border-[#D5A6A1]/50'
                    }`}
                  >
                    <div className="text-xs font-medium text-[#854B45] mb-1 truncate">
                      {mem.category === 'Important' ? 'Important information' : mem.category}
                      {mem.tags.length > 0 ? ` · ${mem.tags.slice(0, 2).join(', ')}` : ''}
                    </div>
                    <h3 className="text-sm font-semibold text-[#333632] mb-1 truncate">
                      {mem.title}
                    </h3>
                    <p className="text-xs text-[#5E4A47] line-clamp-2 leading-relaxed">
                      {mem.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#344C3B]">
                Documents
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="text-xs font-semibold text-[#4E634B] hover:text-[#344C3B] transition-colors cursor-pointer"
              >
                Manage files →
              </button>
            </div>

            {recentDocuments.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="w-full text-left memoir-sage-surface hover:brightness-[0.98] border border-dashed border-[#879B83] rounded-2xl p-5 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#344C3B] flex items-center justify-center text-[#FAF8F4] shrink-0">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#344C3B]">Upload a PDF or TXT file</p>
                    <p className="text-xs text-[#4E634B]">Extract text and ask grounded questions</p>
                  </div>
                </div>
              </button>
            ) : (
              <div className="divide-y divide-[#879B83]/25 memoir-sage-surface border border-[#879B83]/42 rounded-2xl overflow-hidden">
                {recentDocuments.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onNavigate('documents')}
                    className="w-full text-left px-4 py-3.5 hover:bg-[#FAF8F4]/70 transition-colors flex items-start gap-3 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#344C3B] text-[#FAF8F4] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#333632] truncate">{doc.name}</p>
                      <p className="text-xs text-[#4E634B] tabular-nums">
                        {doc.mimeType === 'application/pdf' ? 'PDF' : 'TXT'} · {formatBytes(doc.sizeBytes)} · {formatRelativeDate(doc.createdAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
