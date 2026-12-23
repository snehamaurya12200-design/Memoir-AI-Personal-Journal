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

const CATEGORY_COLOR_HEX: Record<MemoryCategory, string> = {
  Work: '#1D5CE5',
  Projects: '#0F766E',
  Education: '#0369A1',
  Personal: '#BE123C',
  Ideas: '#B45309',
  Important: '#0F172A',
};

const CATEGORY_LABEL_COLORS: Record<MemoryCategory, string> = {
  Work: 'text-[#1D4ED8]',
  Projects: 'text-[#0F766E]',
  Education: 'text-[#0369A1]',
  Personal: 'text-[#BE123C]',
  Ideas: 'text-[#B45309]',
  Important: 'text-[#0F172A]',
};

const CATEGORY_DOT_COLORS: Record<MemoryCategory, string> = {
  Work: 'bg-[#1D5CE5]',
  Projects: 'bg-[#0F766E]',
  Education: 'bg-[#0369A1]',
  Personal: 'bg-[#BE123C]',
  Ideas: 'bg-[#B45309]',
  Important: 'bg-[#0F172A]',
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
    const counts = new Map<MemoryCategory, number>();
    for (const m of memories) {
      counts.set(m.category, (counts.get(m.category) || 0) + 1);
    }
    const maxCount = Math.max(1, ...Array.from(counts.values()));
    const total = Math.max(1, memories.length);
    return MEMORY_CATEGORIES.map((cat) => {
      const count = counts.get(cat) || 0;
      return {
        category: cat,
        label: cat === 'Important' ? 'Important info' : cat,
        count,
        sharePct: count > 0 ? Math.round((count / total) * 100) : 0,
        widthPct: count > 0 ? Math.max(10, Math.round((count / maxCount) * 100)) : 0,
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
      {/* Ocean Blue Editorial Hero */}
      <section className="relative overflow-hidden rounded-3xl memoir-forest-surface text-white shadow-[0_24px_56px_-26px_rgba(29,92,229,0.42)]">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-7 sm:p-10 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wide text-[#BFDBFE] mb-2.5 tabular-nums">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <h1 className="font-display text-3xl sm:text-[42px] font-medium text-white tracking-tight leading-[1.12] mb-3">
              {greeting}, {firstName}.
            </h1>
            <p className="text-sm sm:text-[15px] text-[#E0EDFF] max-w-xl mb-7 leading-relaxed">
              Your mind is for thinking. Ask anything across your saved notes and uploaded documents, or capture something meaningful before it slips away.
            </p>

            <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#1D5CE5] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Ask your memory assistant anything…"
                  className="w-full pl-10 pr-4 py-3 text-sm bg-white border border-white/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#93C5FD] text-[#0F172A] placeholder:text-[#64748B] shadow-sm transition-all"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm focus-visible:outline-white"
              >
                <Sparkles className="w-4 h-4 text-[#93C5FD]" />
                Ask AI
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Quick Action Links */}
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#DBEAFE]">
              <button
                type="button"
                onClick={onNewMemory}
                className="inline-flex items-center gap-1.5 hover:text-white font-semibold transition-colors cursor-pointer focus-visible:outline-white"
              >
                <Plus className="w-3.5 h-3.5 text-[#93C5FD]" />
                New memory
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-1.5 hover:text-white font-semibold transition-colors cursor-pointer focus-visible:outline-white"
              >
                <Upload className="w-3.5 h-3.5 text-[#93C5FD]" />
                Upload file
              </button>
              <button
                type="button"
                onClick={() => onNavigate('suggestions')}
                className="inline-flex items-center gap-1.5 hover:text-white font-semibold transition-colors cursor-pointer focus-visible:outline-white"
              >
                <Lightbulb className="w-3.5 h-3.5 text-[#93C5FD]" />
                Extract notes
              </button>
            </div>
          </div>

          <div className="hidden lg:block lg:col-span-4 relative overflow-hidden bg-[#102D6E]">
            {!imgFailed ? (
              <>
                <img
                  src={ACCENT_IMAGE}
                  alt="Stack of ivory archival index cards and linen notebooks"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover opacity-80"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#1D5CE5] via-[#1D5CE5]/40 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#102D6E]/55 via-transparent to-[#60A5FA]/20 pointer-events-none"
                  aria-hidden="true"
                />
              </>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#102D6E] via-[#1D5CE5] to-[#60A5FA]/60" />
            )}
          </div>
        </div>
      </section>

      {/* Clean Single-Elevation KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('memories')}
          className="text-left p-5 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#BFDBFE] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-18px_rgba(29,92,229,0.28)] transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#64748B]">Saved memories</span>
            <span className="w-8 h-8 rounded-lg bg-[#EDF3FF] text-[#1D5CE5] flex items-center justify-center group-hover:scale-105 transition-transform">
              <BookOpen className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-9 w-14 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F172A]">
              {memories.length}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('documents')}
          className="text-left p-5 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#99F6E4] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-18px_rgba(15,118,110,0.22)] transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#64748B]">Uploaded documents</span>
            <span className="w-8 h-8 rounded-lg bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center group-hover:scale-105 transition-transform">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-9 w-14 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F172A]">
              {documents.length}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('memories')}
          className="text-left p-5 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#BAE6FD] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-18px_rgba(3,105,161,0.22)] transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#64748B]">Active categories</span>
            <span className="w-8 h-8 rounded-lg bg-[#F0F9FF] text-[#0369A1] flex items-center justify-center group-hover:scale-105 transition-transform">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-9 w-14 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F172A]">
              {activeCategories}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('suggestions')}
          className="text-left p-5 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#FDE68A] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-18px_rgba(180,83,9,0.22)] transition-all duration-150 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-[#64748B]">Pending suggestions</span>
            <span className="w-8 h-8 rounded-lg bg-[#FFFBEB] text-[#B45309] flex items-center justify-center group-hover:scale-105 transition-transform">
              <Lightbulb className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-9 w-14 bg-[#F1F5F9] rounded animate-pulse" />
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-mono tabular-nums text-3xl font-semibold text-[#0F172A]">
                {pendingSuggestions}
              </p>
              <span className="text-xs font-semibold text-[#1D5CE5] group-hover:translate-x-0.5 transition-transform">
                {pendingSuggestions > 0 ? 'Review →' : 'Clear'}
              </span>
            </div>
          )}
        </button>
      </section>

      {/* Main Content Split */}
      <div className="grid lg:grid-cols-12 gap-7 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-7">
          {/* Recently Added Memories */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#0F172A]">
                Recently added
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('memories')}
                className="text-xs font-semibold text-[#1D5CE5] hover:text-[#1648B8] transition-colors cursor-pointer"
              >
                View all memories →
              </button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-24 bg-white border border-[#E2E8F0] rounded-2xl animate-pulse"
                  />
                ))}
              </div>
            ) : recentMemories.length === 0 ? (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-9 text-center">
                <p className="font-display text-xl text-[#0F172A] mb-2">
                  Start your knowledge journal
                </p>
                <p className="text-sm text-[#64748B] mb-6 max-w-sm mx-auto leading-relaxed">
                  Save your first memory card or upload a PDF/TXT document so the assistant can answer questions from your own notes.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onNewMemory}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] rounded-xl transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Create memory
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('documents')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Upload document
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9] bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-[0_8px_24px_-20px_rgba(15,23,42,0.12)]">
                {recentMemories.map((mem) => (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => onSelectMemory(mem)}
                    className="w-full text-left px-5 py-4 hover:bg-[#F8FAFC] transition-colors cursor-pointer block group"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#64748B] mb-1">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          CATEGORY_DOT_COLORS[mem.category] || 'bg-[#1D5CE5]'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`font-semibold ${
                          CATEGORY_LABEL_COLORS[mem.category] || 'text-[#1D4ED8]'
                        }`}
                      >
                        {mem.category === 'Important' ? 'Important information' : mem.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRelativeDate(mem.createdAt)}</span>
                    </div>
                    <h3 className="text-[15.5px] font-semibold text-[#0F172A] group-hover:text-[#1D5CE5] transition-colors mb-1 truncate">
                      {mem.title}
                    </h3>
                    <p className="text-sm text-[#475569] line-clamp-2 leading-relaxed">
                      {mem.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Stacked Knowledge Mix & Category Bars */}
          {memories.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-medium text-[#0F172A]">
                  Knowledge mix
                </h2>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#1D5CE5]">
                  {memories.length} total
                </span>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_8px_24px_-20px_rgba(15,23,42,0.12)]">
                {/* Multi-Segment Composition Bar */}
                <div className="h-3.5 w-full rounded-full bg-[#F1F5F9] overflow-hidden flex gap-0.5 p-0.5">
                  {categoryDistribution
                    .filter((row) => row.count > 0)
                    .map((row) => (
                      <div
                        key={`seg-${row.category}`}
                        title={`${row.label}: ${row.count} (${row.sharePct}%)`}
                        className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-500"
                        style={{
                          width: `${Math.max(4, (row.count / memories.length) * 100)}%`,
                          backgroundColor: CATEGORY_COLOR_HEX[row.category],
                        }}
                      />
                    ))}
                </div>

                {/* Category Bars */}
                <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
                  {categoryDistribution.map((row) => (
                    <div key={row.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0F172A] flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: CATEGORY_COLOR_HEX[row.category] }}
                            aria-hidden="true"
                          />
                          {row.label}
                        </span>
                        <span className="font-mono tabular-nums text-[#475569]">
                          {row.count} <span className="text-[#94A3B8]">({row.sharePct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${row.widthPct}%`,
                            backgroundColor: CATEGORY_COLOR_HEX[row.category],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-7">
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#0F172A]">
                Worth revisiting
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('suggestions')}
                className="text-xs font-semibold text-[#1D5CE5] hover:text-[#1648B8] transition-colors cursor-pointer"
              >
                Extract notes →
              </button>
            </div>

            {suggestedMemories.length === 0 ? (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
                <p className="text-sm text-[#475569] leading-relaxed">
                  As you save notes across categories, Memoir AI gently resurfaces memorable insights here so great ideas stay front of mind.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {suggestedMemories.map((mem) => (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => onSelectMemory(mem)}
                    className="w-full text-left rounded-2xl p-4.5 bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#BFDBFE] transition-all duration-150 hover:-translate-y-0.5 cursor-pointer block"
                  >
                    <div
                      className={`text-xs font-semibold mb-1 truncate ${
                        CATEGORY_LABEL_COLORS[mem.category] || 'text-[#1D4ED8]'
                      }`}
                    >
                      {mem.category === 'Important' ? 'Important information' : mem.category}
                      {mem.tags.length > 0 ? ` · ${mem.tags.slice(0, 2).join(', ')}` : ''}
                    </div>
                    <h3 className="text-sm font-semibold text-[#0F172A] mb-1 truncate">
                      {mem.title}
                    </h3>
                    <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                      {mem.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-medium text-[#0F172A]">
                Documents
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="text-xs font-semibold text-[#1D5CE5] hover:text-[#1648B8] transition-colors cursor-pointer"
              >
                Manage files →
              </button>
            </div>

            {recentDocuments.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="w-full text-left bg-white hover:bg-[#EDF3FF]/60 border border-dashed border-[#CBD5E1] hover:border-[#1D5CE5] rounded-2xl p-5 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#EDF3FF] flex items-center justify-center text-[#1D5CE5] shrink-0">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">Upload a PDF or TXT file</p>
                    <p className="text-xs text-[#64748B]">Extract text and ask grounded questions</p>
                  </div>
                </div>
              </button>
            ) : (
              <div className="divide-y divide-[#F1F5F9] bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
                {recentDocuments.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onNavigate('documents')}
                    className="w-full text-left px-4 py-3.5 hover:bg-[#F8FAFC] transition-colors flex items-start gap-3 cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#EDF3FF] text-[#1D5CE5] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{doc.name}</p>
                      <p className="text-xs text-[#64748B] tabular-nums">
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
