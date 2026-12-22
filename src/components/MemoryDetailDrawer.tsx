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
  Work: { bg: 'bg-[#E7EDE5] border-[#879B83]/40', text: 'text-[#344C3B]', muted: 'text-[#4E634B]' },
  Projects: { bg: 'bg-[#F3EEE7] border-[#A99B8C]/40', text: 'text-[#344C3B]', muted: 'text-[#6B5F52]' },
  Education: { bg: 'bg-[#ECE6DC] border-[#A99B8C]/40', text: 'text-[#5B4F43]', muted: 'text-[#6B5F52]' },
  Personal: { bg: 'bg-[#F1DFDA] border-[#D5A6A1]/60', text: 'text-[#7D4540]', muted: 'text-[#854B45]' },
  Ideas: { bg: 'bg-[#F7ECE8] border-[#D5A6A1]/50', text: 'text-[#854B45]', muted: 'text-[#6E3B36]' },
  Important: { bg: 'memoir-forest-surface border-[#26392C]', text: 'text-[#FAF8F4]', muted: 'text-[#D5A6A1]' },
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
      className="fixed inset-0 z-50 flex justify-end bg-[#26392C]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Memory details"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-full bg-[#FAF8F4] border-l border-[#A99B8C]/40 shadow-2xl flex flex-col animate-memoir-drawer-in"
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
                  ? 'text-[#FAF8F4] hover:bg-[#FAF8F4]/15'
                  : 'text-[#57524C] hover:text-[#344C3B] hover:bg-[#FAF8F4]/70'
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
                  ? 'text-[#DCE5D9] hover:text-[#FAF8F4] hover:bg-[#FAF8F4]/15'
                  : 'text-[#57524C] hover:text-[#344C3B] hover:bg-[#FAF8F4]/70'
              }`}
              aria-label="Close reader"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-7 space-y-6">
          <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#344C3B] leading-snug">
            {memory.title}
          </h2>

          <div className="text-[15.5px] text-[#333632] leading-[1.8] whitespace-pre-wrap break-words">
            {memory.description}
          </div>

          {memory.tags.length > 0 && (
            <div className="pt-4 border-t border-[#A99B8C]/30">
              <p className="text-xs font-semibold text-[#6B5F52] mb-1.5">Tags</p>
              <p className="text-sm font-medium text-[#854B45]">{memory.tags.join('  ·  ')}</p>
            </div>
          )}

          <div className="pt-4 border-t border-[#A99B8C]/30 grid grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-[#F3EEE7]">
              <span className="block text-[#6B5F52] mb-0.5">Created</span>
              <span className="font-mono tabular-nums text-[#333632] font-medium">
                {formatFullDate(memory.createdAt)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#F3EEE7]">
              <span className="block text-[#6B5F52] mb-0.5">Last updated</span>
              <span className="font-mono tabular-nums text-[#333632] font-medium">
                {formatFullDate(memory.updatedAt)}
              </span>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#A99B8C]/30 bg-[#F3EEE7] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onAskAbout(memory)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-[#F1DFDA]" />
            Ask assistant
          </button>

          <div className="flex items-center gap-2">
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-2 text-xs font-medium text-[#57524C] hover:bg-[#E8E0D5] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(memory)}
                  className="px-3.5 py-2 text-xs font-semibold text-[#FAF8F4] bg-[#854B45] hover:bg-[#6E3B36] rounded-lg cursor-pointer"
                >
                  Confirm delete
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(memory)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#344C3B] hover:bg-[#E7EDE5] rounded-xl transition-colors cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#854B45] hover:bg-[#F1DFDA] rounded-xl transition-colors cursor-pointer"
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
