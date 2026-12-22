import { MEMORY_CATEGORIES, type MemoryCategory } from './types.ts';

// Verbatim schema constraints synchronized with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  ID_MAX: 128,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MAX: 120,
  BIO_MAX: 400,
  PHOTO_URL_MAX: 500,
  MEMORY_TITLE_MAX: 160,
  MEMORY_DESC_MAX: 6000,
  TAG_MAX_COUNT: 10,
  TAG_MAX_LENGTH: 40,
  DOC_NAME_MAX: 240,
  DOC_SIZE_MAX_BYTES: 15 * 1024 * 1024, // 15 MB
  DOC_PAGE_MAX: 500,
  DOC_CHUNK_MAX_COUNT: 60,
  DOC_CHUNK_MAX_LENGTH: 2500,
  DOC_SUMMARY_MAX: 1200,
  DOC_PREVIEW_MAX: 2000,
  CONV_TITLE_MAX: 160,
  MSG_CONTENT_MAX: 12000,
  CITATION_MAX_COUNT: 12,
  SUGGESTION_DESC_MAX: 4000,
  SUGGESTION_REASON_MAX: 500,
  SUGGESTION_PREVIEW_MAX: 300,
  SENSITIVITY_NOTE_MAX: 400,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function sanitizeCategory(value: unknown): MemoryCategory {
  if (typeof value === 'string' && (MEMORY_CATEGORIES as readonly string[]).includes(value)) {
    return value as MemoryCategory;
  }
  return 'Personal';
}

export function sanitizeTags(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [];

  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const tag = item.trim().toLowerCase().slice(0, LIMITS.TAG_MAX_LENGTH);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    cleaned.push(tag);
    if (cleaned.length >= LIMITS.TAG_MAX_COUNT) break;
  }

  return cleaned;
}

export function validateSafeUrl(url: string): string {
  const trimmed = url.trim().slice(0, LIMITS.PHOTO_URL_MAX);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDate(date: Date | null | undefined): string {
  if (!date) return 'Just now';
  const now = Date.now();
  const diffMs = now - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
}

export function formatFullDate(date: Date | null | undefined): string {
  if (!date) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
