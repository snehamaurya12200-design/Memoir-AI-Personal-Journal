import React, { useMemo, useState } from 'react';
import { LayoutGrid, List, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  MEMORY_CATEGORIES,
  type MemoryCard,
  type MemoryCategory,
  type RetrievalHit,
} from '../shared/types.ts';
import { semanticRetrieve, type DocChunkPayload } from '../lib/api.ts';
import { formatRelativeDate } from '../shared/validation.ts';

interface MemoriesViewProps {
  memories: MemoryCard[];
  chunks: DocChunkPayload[];
  loading: boolean;
  onNewMemory: () => void;
  onSelectMemory: (memory: MemoryCard) => void;
  onEditMemory: (memory: MemoryCard) => void;
  onDeleteMemory: (memory: MemoryCard) => void;
  onOpenDocument: (docId: string) => void;
}

type SortOption = 'updated' | 'created' | 'accessed' | 'title';
type ViewMode = 'grid' | 'list';

const EMPTY_IMAGE = '/src/assets/images/memoir_empty_archive_1797945542543.jpg';

const CATEGORY_SURFACE: Record<
  MemoryCategory,
  { card: string; label: string; dot: string; divider: string; hover: string }
> = {
  Work: {
    card: 'bg-white border-[#E2E8F0] hover:border-[#93C5FD]',
    label: 'text-[#1D4ED8]',
    dot: 'bg-[#1D5CE5]',
    divider: 'border-[#E2E8F0]',
    hover: 'hover:bg-[#F8FAFC]',
  },
  Projects: {
    card: 'bg-white border-[#E2E8F0] hover:border-[#5EEAD4]',
    label: 'text-[#0F766E]',
    dot: 'bg-[#0F766E]',
    divider: 'border-[#E2E8F0]',
    hover: 'hover:bg-[#F8FAFC]',
  },
  Education: {
    card: 'bg-white border-[#E2E8F0] hover:border-[#7DD3FC]',
    label: 'text-[#0369A1]',
    dot: 'bg-[#0369A1]',
    divider: 'border-[#E2E8F0]',
    hover: 'hover:bg-[#F8FAFC]',
  },
  Personal: {
    card: 'bg-white border-[#E2E8F0] hover:border-[#FDA4AF]',
    label: 'text-[#BE123C]',
    dot: 'bg-[#BE123C]',
    divider: 'border-[#E2E8F0]',
    hover: 'hover:bg-[#F8FAFC]',
  },
  Ideas: {
    card: 'bg-white border-[#E2E8F0] hover:border-[#FCD34D]',
    label: 'text-[#B45309]',
    dot: 'bg-[#B45309]',
    divider: 'border-[#E2E8F0]',
    hover: 'hover:bg-[#F8FAFC]',
  },
  Important: {
    card: 'bg-white border-[#CBD5E1] hover:border-[#0F172A]',
    label: 'text-[#0F172A]',
    dot: 'bg-[#0F172A]',
    divider: 'border-[#E2E8F0]',
    hover: 'hover:bg-[#F8FAFC]',
  },
};

export function MemoriesView({
  memories,
  chunks,
  loading,
  onNewMemory,
  onSelectMemory,
  onEditMemory,
  onDeleteMemory,
  onOpenDocument,
}: MemoriesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | MemoryCategory>('All');
  const [sortBy, setSortBy] = useState<SortOption>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [semanticResults, setSemanticResults] = useState<RetrievalHit[] | null>(null);
  const [semanticUsed, setSemanticUsed] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [emptyImgFailed, setEmptyImgFailed] = useState(false);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: memories.length };
    for (const cat of MEMORY_CATEGORIES) counts[cat] = 0;
    for (const m of memories) {
      counts[m.category] = (counts[m.category] || 0) + 1;
    }
    return counts;
  }, [memories]);

  const recentlyAccessed = useMemo(() => {
    return [...memories]
      .sort((a, b) => (b.lastAccessedAt?.getTime() || 0) - (a.lastAccessedAt?.getTime() || 0))
      .slice(0, 4);
  }, [memories]);

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [...memories];

    if (selectedCategory !== 'All') {
      list = list.filter((m) => m.category === selectedCategory);
    }

    if (q && !semanticResults) {
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0);
      if (sortBy === 'accessed') {
        return (b.lastAccessedAt?.getTime() || 0) - (a.lastAccessedAt?.getTime() || 0);
      }
      return (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0);
    });

    return list;
  }, [memories, selectedCategory, searchQuery, sortBy, semanticResults]);

  async function handleSmartSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSemanticResults(null);
      setSearchError(null);
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const data = await semanticRetrieve({
        query: q,
        memories,
        chunks,
        topK: 12,
        useSemantic: true,
      });
      setSemanticResults(data.results);
      setSemanticUsed(data.semanticUsed);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSearching(false);
    }
  }

  function clearSearch() {
    setSearchQuery('');
    setSemanticResults(null);
    setSearchError(null);
  }

  function handleDeleteClick(mem: MemoryCard) {
    if (confirmDeleteId === mem.id) {
      setConfirmDeleteId(null);
      onDeleteMemory(mem);
    } else {
      setConfirmDeleteId(mem.id);
    }
  }

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#0F172A] tracking-tight mb-1">
            Memories
          </h1>
          <p className="text-sm text-[#475569]">
            Organise notes, facts, and ideas—colour-coded by category and searchable by meaning.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewMemory}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto shadow-[0_8px_18px_-10px_rgba(29,92,229,0.5)]"
        >
          <Plus className="w-4 h-4 text-[#BFDBFE]" />
          New memory
        </button>
      </div>

      {/* Smart Search Bar */}
      <form
        onSubmit={handleSmartSearch}
        className="bg-[#EDF3FF] border border-[#C7DBFF] focus-within:border-[#1D5CE5] focus-within:ring-2 focus-within:ring-[#1D5CE5]/20 rounded-2xl p-2 flex flex-col sm:flex-row gap-2 transition-all"
      >
        <div className="relative flex-1 bg-white rounded-xl border border-[#DBEAFE]">
          <Search className="w-4 h-4 text-[#1D5CE5] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!e.target.value.trim()) setSemanticResults(null);
            }}
            placeholder='Try a natural query like "What did we decide about launch timelines?"'
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-transparent focus:outline-none text-[#0F172A] placeholder:text-[#94A3B8]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={searching || !searchQuery.trim()}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {searching ? 'Searching…' : 'Smart search'}
        </button>
      </form>

      {searchError && (
        <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-sm text-[#9F1239]">
          {searchError}
        </div>
      )}

      {/* Semantic Search Results View */}
      {semanticResults && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="text-sm text-[#475569]">
              Showing{' '}
              <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                {semanticResults.length}
              </span>{' '}
              relevant {semanticResults.length === 1 ? 'result' : 'results'}
              <span className="mx-2 text-[#CBD5E1]">·</span>
              <span>{semanticUsed ? 'Semantic + keyword ranking' : 'Keyword ranking'}</span>
            </div>
            <button
              type="button"
              onClick={clearSearch}
              className="text-xs font-semibold text-[#1D5CE5] hover:text-[#1648B8] hover:underline cursor-pointer"
            >
              Back to all memories
            </button>
          </div>

          {semanticResults.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
              <p className="text-sm text-[#475569]">
                No saved memories or document excerpts closely matched “{searchQuery}”.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {semanticResults.map((hit) => {
                const pct = Math.max(0, Math.min(100, Math.round(hit.score * 100)));
                const isDoc = hit.type === 'document';
                return (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => {
                      if (hit.type === 'memory') {
                        const mem = memories.find((m) => m.id === hit.sourceId);
                        if (mem) onSelectMemory(mem);
                      } else {
                        onOpenDocument(hit.sourceId);
                      }
                    }}
                    className={`w-full text-left rounded-2xl p-5 border transition-colors block cursor-pointer ${
                      isDoc
                        ? 'bg-[#EDF3FF]/60 hover:bg-[#EDF3FF] border-[#C7DBFF]'
                        : 'bg-white hover:bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#93C5FD]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-xs text-[#64748B] mb-2">
                      <span>
                        <span
                          className={`font-semibold ${isDoc ? 'text-[#163E96]' : 'text-[#0F766E]'}`}
                        >
                          {isDoc
                            ? 'Document'
                            : hit.category === 'Important'
                              ? 'Important information'
                              : hit.category || 'Memory'}
                        </span>
                        <span className="mx-1.5">·</span>
                        <span className="capitalize">{hit.matchType} match</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:block w-20 h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <span
                            className={`block h-full rounded-full ${
                              isDoc ? 'bg-[#1D5CE5]' : 'bg-[#0F766E]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                          {pct}%
                        </span>
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-[#0F172A] mb-1">{hit.title}</h3>
                    <p className="text-sm text-[#475569] line-clamp-3 leading-relaxed">
                      {hit.snippet}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Standard Browse Mode */}
      {!semanticResults && (
        <>
          {/* Recently Accessed Strip */}
          {recentlyAccessed.length > 0 && selectedCategory === 'All' && !searchQuery.trim() && (
            <section className="space-y-3">
              <h2 className="text-xs font-semibold tracking-wide text-[#64748B]">
                Recently accessed
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {recentlyAccessed.map((mem) => {
                  const style = CATEGORY_SURFACE[mem.category] || CATEGORY_SURFACE.Projects;
                  return (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => onSelectMemory(mem)}
                      className={`text-left border rounded-xl p-3.5 transition-all cursor-pointer hover:shadow-[0_4px_14px_-6px_rgba(15,23,42,0.08)] ${style.card}`}
                    >
                      <p className="text-[11px] mb-1 truncate flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
                        <span className={`font-semibold ${style.label}`}>
                          {mem.category === 'Important' ? 'Important info' : mem.category}
                        </span>
                        <span className="text-[#64748B] tabular-nums">
                          · {formatRelativeDate(mem.lastAccessedAt)}
                        </span>
                      </p>
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{mem.title}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filter, Sort & View Mode Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl self-start">
              {(['All', ...MEMORY_CATEGORIES] as const).map((cat) => {
                const active = selectedCategory === cat;
                const count = categoryCounts[cat] || 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#0F172A] shadow-sm'
                        : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/60'
                    }`}
                  >
                    <span>{cat}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono tabular-nums text-[10px] ${
                          active ? 'text-[#1D5CE5]' : 'text-[#64748B]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 self-start lg:self-auto">
              <div className="flex items-center gap-2 text-xs text-[#475569]">
                <label htmlFor="sort-memories" className="whitespace-nowrap font-medium">
                  Sort
                </label>
                <select
                  id="sort-memories"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A]"
                >
                  <option value="updated">Recently updated</option>
                  <option value="created">Recently created</option>
                  <option value="accessed">Recently accessed</option>
                  <option value="title">Title (A–Z)</option>
                </select>
              </div>

              <div
                className="inline-flex items-center p-0.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg"
                role="group"
                aria-label="View layout"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-[#1D5CE5] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-[#1D5CE5] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Memories Collection */}
          {loading ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-2xl bg-[#E2E8F0]/60 animate-pulse"
                />
              ))}
            </div>
          ) : filteredMemories.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-3xl overflow-hidden grid md:grid-cols-12 items-stretch shadow-[0_12px_28px_-20px_rgba(15,23,42,0.12)]">
              <div className="md:col-span-5 bg-[#F1F5F9] min-h-[220px]">
                {!emptyImgFailed ? (
                  <img
                    src={EMPTY_IMAGE}
                    alt="Minimalist folder and pen on a clean desk"
                    referrerPolicy="no-referrer"
                    onError={() => setEmptyImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full memoir-dropzone-surface" />
                )}
              </div>
              <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
                <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#0F172A] mb-2">
                  {selectedCategory === 'All' && !searchQuery.trim()
                    ? 'Your memory shelf is ready'
                    : 'No matching memories'}
                </h2>
                <p className="text-sm text-[#475569] leading-relaxed mb-6 max-w-md">
                  {selectedCategory === 'All' && !searchQuery.trim()
                    ? 'Capture decisions, study notes, project plans, or personal references. Every saved card becomes searchable by meaning and available to your AI assistant.'
                    : 'Try clearing your filter or switching to Smart Search to find related notes.'}
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onNewMemory}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] rounded-xl transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#BFDBFE]" />
                    Add first memory
                  </button>
                  {selectedCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('All')}
                      className="px-4 py-2.5 text-sm font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] rounded-xl transition-colors cursor-pointer"
                    >
                      Show all categories
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMemories.map((mem) => {
                const confirming = confirmDeleteId === mem.id;
                const style = CATEGORY_SURFACE[mem.category] || CATEGORY_SURFACE.Projects;
                const isImportant = mem.category === 'Important';
                return (
                  <article
                    key={mem.id}
                    className={`group border rounded-2xl overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-16px_rgba(15,23,42,0.14)] ${style.card}`}
                  >
                    {isImportant && (
                      <div className="px-5 py-2 bg-[#0F172A] text-white text-[11px] font-semibold tracking-wide flex items-center justify-between">
                        <span>Important information</span>
                        <span className="font-mono tabular-nums text-[#93C5FD] font-normal">
                          {formatRelativeDate(mem.createdAt)}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectMemory(mem)}
                      className="text-left flex-1 p-5 pb-4 cursor-pointer"
                    >
                      {!isImportant && (
                        <div className="flex items-center gap-2 text-xs text-[#64748B] mb-2">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
                          <span className={`font-semibold ${style.label}`}>{mem.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatRelativeDate(mem.createdAt)}</span>
                        </div>
                      )}
                      <h3 className="text-[15.5px] font-semibold text-[#0F172A] leading-snug mb-2 line-clamp-2">
                        {mem.title}
                      </h3>
                      <p className="text-sm text-[#475569] leading-relaxed line-clamp-3">
                        {mem.description}
                      </p>
                    </button>

                    <div
                      className={`px-5 py-3 border-t flex items-center justify-between gap-2 mt-auto ${style.divider}`}
                    >
                      <span className="text-xs text-[#64748B] truncate">
                        {mem.tags.length > 0 ? mem.tags.slice(0, 3).join(' · ') : 'No tags'}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-md cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClick(mem)}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] rounded-md cursor-pointer"
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditMemory(mem)}
                              className="p-1.5 rounded-md text-[#64748B] hover:text-[#1D5CE5] hover:bg-[#EDF3FF] transition-colors cursor-pointer"
                              aria-label={`Edit ${mem.title}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClick(mem)}
                              className="p-1.5 rounded-md text-[#64748B] hover:text-[#BE123C] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                              aria-label={`Delete ${mem.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
              {filteredMemories.map((mem) => {
                const confirming = confirmDeleteId === mem.id;
                const style = CATEGORY_SURFACE[mem.category] || CATEGORY_SURFACE.Projects;
                return (
                  <div
                    key={mem.id}
                    className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${style.hover}`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectMemory(mem)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B] mb-0.5">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
                        <span className={`font-semibold ${style.label}`}>
                          {mem.category === 'Important' ? 'Important information' : mem.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatRelativeDate(mem.updatedAt)}</span>
                        {mem.tags.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{mem.tags.slice(0, 3).join(', ')}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-[15px] font-semibold text-[#0F172A] truncate">
                        {mem.title}
                      </h3>
                      <p className="text-xs text-[#475569] truncate mt-0.5">
                        {mem.description}
                      </p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-md cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(mem)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] rounded-md cursor-pointer"
                          >
                            Delete
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditMemory(mem)}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#1D5CE5] hover:bg-[#EDF3FF] transition-colors cursor-pointer"
                            aria-label={`Edit ${mem.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(mem)}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#BE123C] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                            aria-label={`Delete ${mem.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
