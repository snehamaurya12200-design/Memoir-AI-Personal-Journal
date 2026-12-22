import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { MEMORY_CATEGORIES, type MemoryCard, type MemoryCategory } from '../shared/types.ts';
import { LIMITS, sanitizeTags } from '../shared/validation.ts';

interface MemoryModalProps {
  open: boolean;
  initial?: MemoryCard | null;
  onClose: () => void;
  onSave: (data: {
    title: string;
    description: string;
    category: MemoryCategory;
    tags: string[];
  }) => Promise<void>;
}

export function MemoryModal({ open, initial, onClose, onSave }: MemoryModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('Personal');
  const [tagsInput, setTagsInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title);
      setDescription(initial.description);
      setCategory(initial.category);
      setTagsInput(initial.tags.join(', '));
    } else {
      setTitle('');
      setDescription('');
      setCategory('Personal');
      setTagsInput('');
    }
    setError(null);
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsedTags = useMemo(() => sanitizeTags(tagsInput), [tagsInput]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (!cleanTitle) {
      setError('Please enter a title for this memory.');
      return;
    }
    if (!cleanDesc) {
      setError('Please write a description or note to save.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: cleanTitle,
        description: cleanDesc,
        category,
        tags: parsedTags,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save memory.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26392C]/45 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#F3EEE7] border border-[#A99B8C]/45 rounded-2xl shadow-[0_28px_72px_-20px_rgba(38,57,44,0.4)] overflow-hidden animate-memoir-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 memoir-forest-surface flex items-center justify-between">
          <h2 id="memory-modal-title" className="font-display text-xl font-medium text-[#FAF8F4]">
            {initial ? 'Edit memory' : 'New memory'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#DCE5D9] hover:text-[#FAF8F4] hover:bg-[#FAF8F4]/12 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="mem-title" className="block text-sm font-semibold text-[#344C3B] mb-1.5">
              Title
            </label>
            <input
              id="mem-title"
              type="text"
              maxLength={LIMITS.MEMORY_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Q1 roadmap priorities from Maya's review"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 focus:border-[#344C3B] text-[#333632] placeholder:text-[#6B5F52]"
              autoFocus
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="mem-desc" className="block text-sm font-semibold text-[#344C3B]">
                Description
              </label>
              <span className="text-xs font-mono tabular-nums text-[#6B5F52]">
                {description.length} / {LIMITS.MEMORY_DESC_MAX}
              </span>
            </div>
            <textarea
              id="mem-desc"
              rows={6}
              maxLength={LIMITS.MEMORY_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write the details, context, decisions, or facts you want to remember later..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 focus:border-[#344C3B] text-[#333632] placeholder:text-[#6B5F52] leading-relaxed resize-y"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mem-cat" className="block text-sm font-semibold text-[#344C3B] mb-1.5">
                Category
              </label>
              <select
                id="mem-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as MemoryCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 focus:border-[#344C3B] text-[#333632]"
              >
                {MEMORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'Important' ? 'Important information' : cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mem-tags" className="block text-sm font-semibold text-[#344C3B] mb-1.5">
                Tags <span className="text-xs font-normal text-[#6B5F52]">(comma-separated)</span>
              </label>
              <input
                id="mem-tags"
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="strategy, q1, design"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#879B83]/35 focus:border-[#344C3B] text-[#333632] placeholder:text-[#6B5F52]"
              />
            </div>
          </div>

          {parsedTags.length > 0 && (
            <p className="text-xs text-[#57524C] -mt-2">
              Saved tags:{' '}
              <span className="text-[#854B45] font-semibold">{parsedTags.join(' · ')}</span>
            </p>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-[#F1DFDA] border border-[#D5A6A1] text-sm text-[#6E3B36]">
              {error}
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#A99B8C]/30">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#57524C] hover:text-[#344C3B] hover:bg-[#E8E0D5] rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              {saving ? 'Saving…' : initial ? 'Save changes' : 'Save memory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
