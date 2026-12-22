import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

// Lightweight in-memory embedding cache keyed by SHA-256 hash of content
const MAX_CACHE_ENTRIES = 1200;
const embeddingCache = new Map<string, number[]>();

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function cacheEmbedding(key: string, vec: number[]): void {
  if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey) embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, vec);
}

export async function embedTexts(texts: string[]): Promise<Array<number[] | null>> {
  if (texts.length === 0) return [];
  const results: Array<number[] | null> = new Array(texts.length).fill(null);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];

  for (let i = 0; i < texts.length; i++) {
    const clean = texts[i].trim().slice(0, 2200);
    if (!clean) continue;
    const key = hashText(clean);
    const cached = embeddingCache.get(key);
    if (cached) {
      results[i] = cached;
    } else {
      missingIndices.push(i);
      missingTexts.push(clean);
    }
  }

  if (missingTexts.length === 0) return results;

  const ai = getGeminiClient();
  // gemini-embedding-2 aggregates arrays into a single multimodal embedding,
  // so embed each distinct text individually with bounded concurrency and cache it.
  const concurrency = 6;
  for (let start = 0; start < missingTexts.length; start += concurrency) {
    const batch = missingTexts.slice(start, start + concurrency);
    const batchResponses = await Promise.allSettled(
      batch.map((text) =>
        ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: text,
        })
      )
    );

    batchResponses.forEach((res, j) => {
      if (res.status !== 'fulfilled') return;
      const values = res.value.embeddings?.[0]?.values;
      if (Array.isArray(values) && values.length > 0) {
        const origIdx = missingIndices[start + j];
        const key = hashText(batch[j]);
        cacheEmbedding(key, values);
        results[origIdx] = values;
      }
    });
  }

  return results;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'was',
  'one', 'our', 'out', 'has', 'have', 'had', 'what', 'when', 'where', 'which',
  'who', 'why', 'how', 'this', 'that', 'with', 'from', 'they', 'been', 'will',
  'about', 'into', 'than', 'them', 'then', 'does', 'did', 'some', 'more',
  'saved', 'memory', 'memories', 'document', 'documents', 'tell', 'show',
  'find', 'list', 'please', 'could', 'would', 'should',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function lexicalScore(query: string, text: string): number {
  const qTokens = Array.from(new Set(tokenize(query)));
  if (qTokens.length === 0) return 0;
  const hay = text.toLowerCase();
  let matches = 0;
  for (const token of qTokens) {
    if (hay.includes(token)) matches += 1;
  }
  const exactBonus = hay.includes(query.trim().toLowerCase()) ? 0.25 : 0;
  return Math.min(1, matches / qTokens.length + exactBonus);
}

export interface SearchableItem {
  id: string;
  sourceId: string;
  type: 'memory' | 'document';
  title: string;
  category?: string;
  text: string;
}

export interface RankedSearchItem extends SearchableItem {
  score: number;
  semanticScore: number;
  keywordScore: number;
  matchType: 'semantic' | 'keyword' | 'hybrid';
}

export async function rankKnowledgeItems(
  query: string,
  items: SearchableItem[],
  topK = 8,
  useSemantic = true
): Promise<{ results: RankedSearchItem[]; semanticUsed: boolean }> {
  if (items.length === 0) return { results: [], semanticUsed: false };

  let semanticUsed = false;
  let queryVec: number[] | null = null;
  let itemVecs: Array<number[] | null> = new Array(items.length).fill(null);

  if (useSemantic) {
    try {
      const cappedItems = items.slice(0, 120);
      const textsToEmbed = [
        query,
        ...cappedItems.map((it) => `${it.title}\n${it.category ? it.category + ' · ' : ''}${it.text}`),
      ];
      const vecs = await embedTexts(textsToEmbed);
      queryVec = vecs[0];
      for (let i = 0; i < cappedItems.length; i++) {
        itemVecs[i] = vecs[i + 1];
      }
      semanticUsed = Boolean(queryVec && itemVecs.some((v) => v !== null));
    } catch (err) {
      console.warn('Semantic embedding retrieval unavailable, falling back to lexical ranking:', err);
      semanticUsed = false;
    }
  }

  const scored: RankedSearchItem[] = items.map((item, idx) => {
    const kw = lexicalScore(query, `${item.title} ${item.category ?? ''} ${item.text}`);
    const vec = itemVecs[idx];
    const sem = queryVec && vec ? Math.max(0, Math.min(1, cosineSimilarity(queryVec, vec))) : 0;

    let combined = kw;
    let matchType: 'semantic' | 'keyword' | 'hybrid' = 'keyword';

    if (semanticUsed && vec) {
      combined = sem * 0.72 + kw * 0.28;
      if (sem >= 0.45 && kw >= 0.2) matchType = 'hybrid';
      else if (sem >= 0.45) matchType = 'semantic';
      else matchType = 'keyword';
    }

    return {
      ...item,
      score: Number(combined.toFixed(4)),
      semanticScore: Number(sem.toFixed(4)),
      keywordScore: Number(kw.toFixed(4)),
      matchType,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return { results: scored.slice(0, topK), semanticUsed };
}

export function extractRetryableMessage(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 500, message: 'Server Gemini API key is not configured.' };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota reached. Please retry in a moment or check Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Please verify it in Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || 'Unexpected server error while calling Gemini.' };
}
