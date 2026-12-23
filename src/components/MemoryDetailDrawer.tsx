import React, { useEffect, useState } from 'react';
import { Check, Copy, MessageSquare, Pencil, Trash2, X } from 'lucide-react';
import type { MemoryCard, MemoryCategory } from '../shared/types.ts';
import { formatFullDate } from '../shared/validation.ts';

interface MemoryDetailDrawerProps {
  memory: MemoryCard | null;
  onClose: () => void;
  onEdit: (memory: MemoryCard) => void;
  onDelete: (memory: MemoryCard) => void;
  onAskAbout: (memory: MemoryCard) => void;
}

const HEADER_THEME: Record<MemoryCategory, { bg: string; text: string; muted: string }> = {
  Work: { bg: 'bg-[#EDF3FF] border-[#C7DBFF]', text: 'text-[#163E96]', muted: 'text-[#475569]' },
  Projects: { bg: 'bg-[#F0FDFA] border-[#99F6E4]', text: 'text-[#0F766E]', muted: 'text-[#475569]' },
  Education: { bg: 'bg-[#F0F9FF] border-[#BAE6FD]', text: 'text-[#0369A1]', muted: 'text-[#475569]' },
  Personal: { bg: 'bg-[#FFF1F2] border-[#FECDD3]', text: 'text-[#9F1239]', muted: 'text-[#475569]' },
  Ideas: { bg: 'bg-[#FFFBEB] border-[#FDE68A]', text: 'text-[#B45309]', muted: 'text-[#475569]' },
  Important: { bg: 'bg-[#0F172A] border-[#0F172A]', text: 'text-white', muted: 'text-[#93C5FD]' },
};

export function MemoryDetailDrawer({
  memory,
  onClose,
  onEdit,
  onDelete,
  onAskAbout,
}: MemoryDetailDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setCopied(false);
    setConfirmDelete(false);
  }, [memory?.id]);

  useEffect(() => {
    if (!memory) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [memory, onClose]);

  if (!memory) return null;

  const theme = HEADER_THEME[memory.category] || HEADER_THEME.Projects;
  const wordCount = memory.description.trim().split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.round(wordCount / 200));

  async function handleCopy() {
    if (!memory) return;
    try {
      await navigator.clipboard.writeText(`${memory.title}\n\n${memory.description}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Memory details"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-full bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col animate-memoir-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`px-6 py-4 border-b flex items-center justify-between gap-3 ${theme.bg}`}>
          <div className={`text-xs flex items-center gap-2 min-w-0 ${theme.muted}`}>
            <span className={`font-semibold ${theme.text}`}>
              {memory.category === 'Important' ? 'Important information' : memory.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{readingMinutes} min read</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                memory.category === 'Important'
                  ? 'text-white hover:bg-white/15'
                  : 'text-[#334155] hover:bg-white/75'
              }`}
              aria-label="Copy memory text"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                memory.category === 'Important'
                  ? 'text-[#CBD5E1] hover:text-white hover:bg-white/15'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/75'
              }`}
              aria-label="Close reader"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-7 space-y-6">
          <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#0F172A] leading-snug">
            {memory.title}
          </h2>

          <div className="text-[15.5px] text-[#1E293B] leading-[1.8] whitespace-pre-wrap break-words">
            {memory.description}
          </div>

          {memory.tags.length > 0 && (
            <div className="pt-4 border-t border-[#E2E8F0]">
              <p className="text-xs font-semibold text-[#64748B] mb-1.5">Tags</p>
              <p className="text-sm font-semibold text-[#1D5CE5]">{memory.tags.join('  ·  ')}</p>
            </div>
          )}

          <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="block text-[#64748B] font-medium mb-0.5">Created</span>
              <span className="font-mono tabular-nums text-[#0F172A] font-semibold">
                {formatFullDate(memory.createdAt)}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="block text-[#64748B] font-medium mb-0.5">Last updated</span>
              <span className="font-mono tabular-nums text-[#0F172A] font-semibold">
                {formatFullDate(memory.updatedAt)}
              </span>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onAskAbout(memory)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] rounded-xl transition-colors whitespace-nowrap cursor-pointer shadow-sm"
          >
            <MessageSquare className="w-4 h-4 text-[#BFDBFE]" />
            Ask assistant
          </button>

          <div className="flex items-center gap-2">
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-2 text-xs font-medium text-[#334155] hover:bg-[#E2E8F0]/60 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(memory)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] rounded-lg cursor-pointer"
                >
                  Confirm delete
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(memory)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#334155] hover:bg-[#E2E8F0]/70 rounded-xl transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#BE123C] hover:bg-[#FFF1F2] rounded-xl transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
