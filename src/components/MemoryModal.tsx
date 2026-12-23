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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_28px_72px_-20px_rgba(15,23,42,0.3)] overflow-hidden animate-memoir-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 id="memory-modal-title" className="font-display text-xl font-medium text-[#0F172A]">
            {initial ? 'Edit memory' : 'New memory'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="mem-title" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
              Title
            </label>
            <input
              id="mem-title"
              type="text"
              maxLength={LIMITS.MEMORY_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Q1 roadmap priorities from Maya's review"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A] placeholder:text-[#94A3B8]"
              autoFocus
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="mem-desc" className="block text-sm font-semibold text-[#0F172A]">
                Description
              </label>
              <span className="text-xs font-mono tabular-nums text-[#64748B]">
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
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A] placeholder:text-[#94A3B8] leading-relaxed resize-y"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mem-cat" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                Category
              </label>
              <select
                id="mem-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as MemoryCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A]"
              >
                {MEMORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'Important' ? 'Important information' : cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mem-tags" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                Tags <span className="text-xs font-normal text-[#64748B]">(comma-separated)</span>
              </label>
              <input
                id="mem-tags"
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="strategy, q1, design"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/25 focus:border-[#1D5CE5] text-[#0F172A] placeholder:text-[#94A3B8]"
              />
            </div>
          </div>

          {parsedTags.length > 0 && (
            <p className="text-xs text-[#475569] -mt-2">
              Saved tags:{' '}
              <span className="text-[#1D5CE5] font-semibold">{parsedTags.join(' · ')}</span>
            </p>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-sm text-[#9F1239]">
              {error}
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] disabled:opacity-60 rounded-xl transition-colors cursor-pointer shadow-sm"
            >
              {saving ? 'Saving…' : initial ? 'Save changes' : 'Save memory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
