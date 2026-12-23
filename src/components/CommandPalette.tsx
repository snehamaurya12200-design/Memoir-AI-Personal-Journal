import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Home,
  Lightbulb,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Upload,
} from 'lucide-react';
import type { DocumentRecord, MemoryCard, NavView } from '../shared/types.ts';
import { formatRelativeDate } from '../shared/validation.ts';

interface CommandPaletteProps {
  open: boolean;
  memories: MemoryCard[];
  documents: DocumentRecord[];
  onClose: () => void;
  onNavigate: (view: NavView) => void;
  onNewMemory: () => void;
  onSelectMemory: (memory: MemoryCard) => void;
  onInspectDocument: (docId: string) => void;
  onQuickAsk: (question: string) => void;
}

interface PaletteItem {
  id: string;
  section: string;
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  memories,
  documents,
  onClose,
  onNavigate,
  onNewMemory,
  onSelectMemory,
  onInspectDocument,
  onQuickAsk,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(id);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    if (q) {
      list.push({
        id: 'ask-ai-query',
        section: 'Assistant',
        title: `Ask AI: "${query.trim()}"`,
        subtitle: 'Search your archive and compose a cited answer',
        icon: MessageSquare,
        onSelect: () => {
          onClose();
          onQuickAsk(query.trim());
        },
      });
    }

    const actions: PaletteItem[] = [
      {
        id: 'act-new-memory',
        section: 'Quick actions',
        title: 'Create a new memory',
        subtitle: 'Capture a note, idea, or key decision',
        icon: Plus,
        onSelect: () => {
          onClose();
          onNewMemory();
        },
      },
      {
        id: 'act-ask',
        section: 'Quick actions',
        title: 'Open AI assistant',
        subtitle: 'Start a conversation across your saved archive',
        icon: MessageSquare,
        onSelect: () => {
          onClose();
          onNavigate('assistant');
        },
      },
      {
        id: 'act-upload',
        section: 'Quick actions',
        title: 'Upload a document',
        subtitle: 'Extract text from PDF, TXT, or Markdown files',
        icon: Upload,
        onSelect: () => {
          onClose();
          onNavigate('documents');
        },
      },
      {
        id: 'act-extract',
        section: 'Quick actions',
        title: 'Extract notes into suggestions',
        subtitle: 'Paste raw text and review candidate cards',
        icon: Lightbulb,
        onSelect: () => {
          onClose();
          onNavigate('suggestions');
        },
      },
      {
        id: 'nav-dashboard',
        section: 'Navigate',
        title: 'Dashboard',
        icon: Home,
        onSelect: () => {
          onClose();
          onNavigate('dashboard');
        },
      },
      {
        id: 'nav-memories',
        section: 'Navigate',
        title: 'All memories',
        icon: BookOpen,
        onSelect: () => {
          onClose();
          onNavigate('memories');
        },
      },
      {
        id: 'nav-documents',
        section: 'Navigate',
        title: 'Documents library',
        icon: FileText,
        onSelect: () => {
          onClose();
          onNavigate('documents');
        },
      },
      {
        id: 'nav-settings',
        section: 'Navigate',
        title: 'Settings & privacy',
        icon: Settings,
        onSelect: () => {
          onClose();
          onNavigate('settings');
        },
      },
    ];

    const matchedMemories = memories
      .filter((m) => {
        if (!q) return false;
        return (
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, 6)
      .map<PaletteItem>((m) => ({
        id: `mem-${m.id}`,
        section: 'Memories',
        title: m.title,
        subtitle: `${m.category === 'Important' ? 'Important information' : m.category} · ${formatRelativeDate(m.updatedAt)}`,
        icon: BookOpen,
        onSelect: () => {
          onClose();
          onSelectMemory(m);
        },
      }));

    const matchedDocs = documents
      .filter((d) => {
        if (!q) return false;
        return (
          d.name.toLowerCase().includes(q) ||
          (d.summary || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 4)
      .map<PaletteItem>((d) => ({
        id: `doc-${d.id}`,
        section: 'Documents',
        title: d.name,
        subtitle: `${d.mimeType === 'application/pdf' ? 'PDF' : 'TXT'} · ${formatRelativeDate(d.createdAt)}`,
        icon: FileText,
        onSelect: () => {
          onClose();
          onInspectDocument(d.id);
        },
      }));

    if (q) {
      list.push(...matchedMemories, ...matchedDocs);
      const matchingActions = actions.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          (a.subtitle || '').toLowerCase().includes(q)
      );
      list.push(...matchingActions);
    } else {
      list.push(...actions.slice(0, 4));
      list.push(
        ...memories.slice(0, 3).map<PaletteItem>((m) => ({
          id: `recent-mem-${m.id}`,
          section: 'Recent memories',
          title: m.title,
          subtitle: `${m.category === 'Important' ? 'Important information' : m.category} · ${formatRelativeDate(m.updatedAt)}`,
          icon: BookOpen,
          onSelect: () => {
            onClose();
            onSelectMemory(m);
          },
        }))
      );
      list.push(...actions.slice(4));
    }

    return list;
  }, [query, memories, documents, onClose, onNavigate, onNewMemory, onSelectMemory, onInspectDocument, onQuickAsk]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLButtonElement>(`[data-idx="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  }

  let lastSection = '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-[#0F172A]/40 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and jump"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_28px_72px_-20px_rgba(15,23,42,0.28)] overflow-hidden animate-memoir-modal-in"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
          <Search className="w-4 h-4 text-[#1D5CE5] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search memories, documents, or jump to an action…"
            className="flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-[11px] font-medium text-[#475569] hover:bg-[#E2E8F0]/60 px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#64748B]">
              No matching memories or actions.
            </p>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const showSection = item.section !== lastSection;
              lastSection = item.section;
              const isActive = idx === activeIndex;
              return (
                <React.Fragment key={item.id}>
                  {showSection && (
                    <p className="px-3 pt-2.5 pb-1 text-[11px] font-semibold tracking-wide text-[#64748B]">
                      {item.section}
                    </p>
                  )}
                  <button
                    type="button"
                    data-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#EDF3FF] text-[#163E96]'
                        : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#1D5CE5]' : 'text-[#64748B]'
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate">{item.title}</span>
                        {item.subtitle && (
                          <span
                            className={`block text-xs truncate ${
                              isActive ? 'text-[#1D5CE5]/80' : 'text-[#64748B]'
                            }`}
                          >
                            {item.subtitle}
                          </span>
                        )}
                      </span>
                    </span>
                    {isActive && <ArrowRight className="w-3.5 h-3.5 text-[#1D5CE5] shrink-0" />}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between text-[11px] text-[#64748B]">
          <span className="tabular-nums font-medium">
            {memories.length} {memories.length === 1 ? 'memory' : 'memories'} · {documents.length}{' '}
            {documents.length === 1 ? 'document' : 'documents'}
          </span>
          <span className="hidden sm:inline">↑↓ to move · Enter to open · Esc to close</span>
        </div>
      </div>
    </div>
  );
}
