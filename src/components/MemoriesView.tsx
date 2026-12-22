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
  { card: string; label: string; divider: string; hover: string }
> = {
  Work: {
    card: 'bg-[#E7EDE5] border-[#879B83]/45 hover:border-[#344C3B]/50',
    label: 'text-[#344C3B]',
    divider: 'border-[#879B83]/28',
    hover: 'hover:bg-[#DCE5D9]/60',
  },
  Projects: {
    card: 'bg-[#F3EEE7] border-[#A99B8C]/42 hover:border-[#4E634B]/55',
    label: 'text-[#4E634B]',
    divider: 'border-[#A99B8C]/28',
    hover: 'hover:bg-[#E8E0D5]/60',
  },
  Education: {
    card: 'bg-[#ECE6DC] border-[#A99B8C]/45 hover:border-[#344C3B]/45',
    label: 'text-[#5B4F43]',
    divider: 'border-[#A99B8C]/30',
    hover: 'hover:bg-[#E3DBD0]/65',
  },
  Personal: {
    card: 'bg-[#F1DFDA] border-[#D5A6A1]/60 hover:border-[#854B45]/45',
    label: 'text-[#7D4540]',
    divider: 'border-[#D5A6A1]/40',
    hover: 'hover:bg-[#EBD2CB]/65',
  },
  Ideas: {
    card: 'bg-[#F7ECE8] border-[#D5A6A1]/50 hover:border-[#854B45]/45',
    label: 'text-[#854B45]',
    divider: 'border-[#D5A6A1]/35',
    hover: 'hover:bg-[#F1DFDA]/70',
  },
  Important: {
    card: 'bg-[#EFECE6] border-[#344C3B]/38 hover:border-[#344C3B]/70',
    label: 'text-[#344C3B]',
    divider: 'border-[#344C3B]/18',
    hover: 'hover:bg-[#E4E0D8]/70',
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
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#344C3B] tracking-tight mb-1">
            Memories
          </h1>
          <p className="text-sm text-[#57524C]">
            Organise notes, facts, and ideas—colour-coded by category and searchable by meaning.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewMemory}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto shadow-sm"
        >
          <Plus className="w-4 h-4 text-[#F1DFDA]" />
          New memory
        </button>
      </div>

      {/* Smart Search Bar */}
      <form
        onSubmit={handleSmartSearch}
        className="bg-[#F3EEE7] border border-[#879B83]/45 focus-within:border-[#344C3B] focus-within:ring-2 focus-within:ring-[#879B83]/30 rounded-2xl p-2 flex flex-col sm:flex-row gap-2 transition-all"
      >
        <div className="relative flex-1 bg-[#FAF8F4] rounded-xl">
          <Search className="w-4 h-4 text-[#4E634B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!e.target.value.trim()) setSemanticResults(null);
            }}
            placeholder='Try a natural query like "What did we decide about launch timelines?"'
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-transparent focus:outline-none text-[#333632] placeholder:text-[#6B5F52]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={clearSearch}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B5F52] hover:text-[#344C3B] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={searching || !searchQuery.trim()}
          className="px-5 py-2.5 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {searching ? 'Searching…' : 'Smart search'}
        </button>
      </form>

      {searchError && (
        <div className="p-3.5 rounded-xl bg-[#F1DFDA] border border-[#D5A6A1] text-sm text-[#6E3B36]">
          {searchError}
        </div>
      )}

      {/* Semantic Search Results View */}
      {semanticResults && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="text-sm text-[#57524C]">
              Showing{' '}
              <span className="font-mono tabular-nums font-semibold text-[#344C3B]">
                {semanticResults.length}
              </span>{' '}
              relevant {semanticResults.length === 1 ? 'result' : 'results'}
              <span className="mx-2 text-[#A99B8C]">·</span>
              <span>{semanticUsed ? 'Semantic + keyword ranking' : 'Keyword ranking'}</span>
            </div>
            <button
              type="button"
              onClick={clearSearch}
              className="text-xs font-semibold text-[#344C3B] hover:underline cursor-pointer"
            >
              Back to all memories
            </button>
          </div>

          {semanticResults.length === 0 ? (
            <div className="bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-2xl p-8 text-center">
              <p className="text-sm text-[#57524C]">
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
                        ? 'bg-[#E7EDE5] hover:bg-[#DCE5D9] border-[#879B83]/50'
                        : 'bg-[#F3EEE7] hover:bg-[#F1DFDA]/60 border-[#A99B8C]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-xs text-[#6B5F52] mb-2">
                      <span>
                        <span
                          className={`font-semibold ${isDoc ? 'text-[#344C3B]' : 'text-[#854B45]'}`}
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
                        <span className="hidden sm:block w-20 h-1.5 rounded-full bg-[#FAF8F4] overflow-hidden">
                          <span
                            className={`block h-full rounded-full ${
                              isDoc ? 'bg-[#344C3B]' : 'bg-[#879B83]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                        <span className="font-mono tabular-nums font-medium text-[#344C3B]">
                          {pct}%
                        </span>
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-[#333632] mb-1">{hit.title}</h3>
                    <p className="text-sm text-[#57524C] line-clamp-3 leading-relaxed">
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
              <h2 className="text-xs font-semibold tracking-wide text-[#6B5F52]">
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
                      className={`text-left border rounded-xl p-3.5 transition-all cursor-pointer ${style.card}`}
                    >
                      <p className="text-[11px] mb-1 truncate">
                        <span className={`font-semibold ${style.label}`}>
                          {mem.category === 'Important' ? 'Important info' : mem.category}
                        </span>{' '}
                        <span className="text-[#6B5F52] tabular-nums">
                          · {formatRelativeDate(mem.lastAccessedAt)}
                        </span>
                      </p>
                      <p className="text-sm font-semibold text-[#333632] truncate">{mem.title}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Filter, Sort & View Mode Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#A99B8C]/32 pb-4">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#EAE3DA] rounded-xl self-start">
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
                        ? 'bg-[#344C3B] text-[#FAF8F4] shadow-sm'
                        : 'text-[#57524C] hover:text-[#344C3B] hover:bg-[#FAF8F4]/70'
                    }`}
                  >
                    <span>{cat}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono tabular-nums text-[10px] ${
                          active ? 'text-[#F1DFDA]' : 'text-[#6B5F52]'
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
              <div className="flex items-center gap-2 text-xs text-[#57524C]">
                <label htmlFor="sort-memories" className="whitespace-nowrap font-medium">
                  Sort
                </label>
                <select
                  id="sort-memories"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#F3EEE7] border border-[#A99B8C]/42 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 text-[#344C3B]"
                >
                  <option value="updated">Recently updated</option>
                  <option value="created">Recently created</option>
                  <option value="accessed">Recently accessed</option>
                  <option value="title">Title (A–Z)</option>
                </select>
              </div>

              <div
                className="inline-flex items-center p-0.5 bg-[#EAE3DA] rounded-lg"
                role="group"
                aria-label="View layout"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[#344C3B] text-[#FAF8F4]'
                      : 'text-[#57524C] hover:text-[#344C3B]'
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
                      ? 'bg-[#344C3B] text-[#FAF8F4]'
                      : 'text-[#57524C] hover:text-[#344C3B]'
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
                  className={`h-44 rounded-2xl animate-pulse ${
                    i % 3 === 0 ? 'bg-[#E7EDE5]' : i % 3 === 1 ? 'bg-[#F3EEE7]' : 'bg-[#F1DFDA]'
                  }`}
                />
              ))}
            </div>
          ) : filteredMemories.length === 0 ? (
            <div className="bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-3xl overflow-hidden grid md:grid-cols-12 items-stretch">
              <div className="md:col-span-5 bg-[#E7EDE5] min-h-[220px]">
                {!emptyImgFailed ? (
                  <img
                    src={EMPTY_IMAGE}
                    alt="Minimalist beige folder and brass pen on a warm desk"
                    referrerPolicy="no-referrer"
                    onError={() => setEmptyImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full memoir-dropzone-surface" />
                )}
              </div>
              <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
                <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#344C3B] mb-2">
                  {selectedCategory === 'All' && !searchQuery.trim()
                    ? 'Your memory shelf is ready'
                    : 'No matching memories'}
                </h2>
                <p className="text-sm text-[#57524C] leading-relaxed mb-6 max-w-md">
                  {selectedCategory === 'All' && !searchQuery.trim()
                    ? 'Capture decisions, study notes, project plans, or personal references. Every saved card becomes searchable by meaning and available to your AI assistant.'
                    : 'Try clearing your filter or switching to Smart Search to find related notes.'}
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onNewMemory}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#F1DFDA]" />
                    Add first memory
                  </button>
                  {selectedCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('All')}
                      className="px-4 py-2.5 text-sm font-medium text-[#344C3B] bg-[#FAF8F4] hover:bg-[#E7EDE5] border border-[#A99B8C]/40 rounded-xl transition-colors cursor-pointer"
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
                    className={`group border rounded-2xl overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-20px_rgba(38,57,44,0.32)] ${style.card}`}
                  >
                    {isImportant && (
                      <div className="px-5 py-2 bg-[#344C3B] text-[#FAF8F4] text-[11px] font-semibold tracking-wide flex items-center justify-between">
                        <span>Important information</span>
                        <span className="font-mono tabular-nums text-[#D5A6A1] font-normal">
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
                        <div className="flex items-center gap-2 text-xs text-[#6B5F52] mb-2">
                          <span className={`font-semibold ${style.label}`}>{mem.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatRelativeDate(mem.createdAt)}</span>
                        </div>
                      )}
                      <h3 className="text-[15.5px] font-semibold text-[#333632] leading-snug mb-2 line-clamp-2">
                        {mem.title}
                      </h3>
                      <p className="text-sm text-[#57524C] leading-relaxed line-clamp-3">
                        {mem.description}
                      </p>
                    </button>

                    <div
                      className={`px-5 py-3 border-t flex items-center justify-between gap-2 mt-auto ${style.divider}`}
                    >
                      <span className="text-xs text-[#6B5F52] truncate">
                        {mem.tags.length > 0 ? mem.tags.slice(0, 3).join(' · ') : 'No tags'}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[11px] font-medium text-[#57524C] hover:bg-[#FAF8F4]/70 rounded-md cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClick(mem)}
                              className="px-2 py-1 text-[11px] font-semibold text-[#FAF8F4] bg-[#854B45] hover:bg-[#6E3B36] rounded-md cursor-pointer"
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditMemory(mem)}
                              className="p-1.5 rounded-md text-[#57524C] hover:text-[#344C3B] hover:bg-[#FAF8F4]/75 transition-colors cursor-pointer"
                              aria-label={`Edit ${mem.title}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClick(mem)}
                              className="p-1.5 rounded-md text-[#57524C] hover:text-[#854B45] hover:bg-[#F1DFDA] transition-colors cursor-pointer"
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
            <div className="divide-y divide-[#A99B8C]/30 bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-2xl overflow-hidden">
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
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B5F52] mb-0.5">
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
                      <h3 className="text-[15px] font-semibold text-[#333632] truncate">
                        {mem.title}
                      </h3>
                      <p className="text-xs text-[#57524C] truncate mt-0.5">
                        {mem.description}
                      </p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 text-xs font-medium text-[#57524C] hover:bg-[#FAF8F4] rounded-md cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(mem)}
                            className="px-2.5 py-1 text-xs font-semibold text-[#FAF8F4] bg-[#854B45] hover:bg-[#6E3B36] rounded-md cursor-pointer"
                          >
                            Delete
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditMemory(mem)}
                            className="p-1.5 rounded-md text-[#57524C] hover:text-[#344C3B] hover:bg-[#FAF8F4]/75 transition-colors cursor-pointer"
                            aria-label={`Edit ${mem.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(mem)}
                            className="p-1.5 rounded-md text-[#57524C] hover:text-[#854B45] hover:bg-[#F1DFDA] transition-colors cursor-pointer"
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
