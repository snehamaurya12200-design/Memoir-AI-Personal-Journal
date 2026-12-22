import type {
  Citation,
  ExtractedDocumentPayload,
  ExtractedSuggestionPayload,
  MemoryCard,
  RetrievalHit,
} from '../shared/types.ts';

export interface DocChunkPayload {
  id: string;
  docId: string;
  docName: string;
  text: string;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const errMsg =
      body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'string'
        ? (body as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }
  return body as T;
}

export async function uploadAndExtractDocument(file: File): Promise<ExtractedDocumentPayload> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/documents/extract', {
    method: 'POST',
    body: form,
  });
  return parseJsonOrThrow<ExtractedDocumentPayload>(res);
}

export async function semanticRetrieve(params: {
  query: string;
  memories: MemoryCard[];
  chunks: DocChunkPayload[];
  topK?: number;
  useSemantic?: boolean;
}): Promise<{ semanticUsed: boolean; results: RetrievalHit[] }> {
  const res = await fetch('/api/retrieve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: params.query,
      memories: params.memories.slice(0, 150).map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        category: m.category,
        tags: m.tags,
      })),
      chunks: params.chunks.slice(0, 200),
      topK: params.topK ?? 12,
      useSemantic: params.useSemantic ?? true,
    }),
  });
  return parseJsonOrThrow<{ semanticUsed: boolean; results: RetrievalHit[] }>(res);
}

export async function askMemoryAssistant(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  memories: MemoryCard[];
  chunks: DocChunkPayload[];
  focusDocumentId?: string;
}): Promise<{
  answer: string;
  foundInKnowledge: boolean;
  citations: Citation[];
  semanticUsed: boolean;
}> {
  const res = await fetch('/api/assistant/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: params.question,
      history: params.history.slice(-10),
      memories: params.memories.slice(0, 150).map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        category: m.category,
        tags: m.tags,
      })),
      chunks: params.chunks.slice(0, 200),
      ...(params.focusDocumentId ? { focusDocumentId: params.focusDocumentId } : {}),
    }),
  });
  return parseJsonOrThrow<{
    answer: string;
    foundInKnowledge: boolean;
    citations: Citation[];
    semanticUsed: boolean;
  }>(res);
}

export async function extractMemorySuggestions(
  notes: string
): Promise<{ suggestions: ExtractedSuggestionPayload[] }> {
  const res = await fetch('/api/suggestions/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes }),
  });
  return parseJsonOrThrow<{ suggestions: ExtractedSuggestionPayload[] }>(res);
}
