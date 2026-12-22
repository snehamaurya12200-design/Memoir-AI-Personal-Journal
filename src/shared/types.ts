export const MEMORY_CATEGORIES = [
  'Personal',
  'Education',
  'Work',
  'Projects',
  'Ideas',
  'Important',
] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export type SuggestionStatus = 'pending' | 'approved' | 'dismissed';

export type NavView =
  | 'dashboard'
  | 'assistant'
  | 'memories'
  | 'documents'
  | 'suggestions'
  | 'settings';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  bio: string;
  photoURL: string;
  aiSuggestionsEnabled: boolean;
  storeChatHistory: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface MemoryCard {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: MemoryCategory;
  tags: string[];
  lastAccessedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface DocumentRecord {
  id: string;
  ownerId: string;
  name: string;
  mimeType: 'application/pdf' | 'text/plain';
  sizeBytes: number;
  pageCount: number;
  chunkCount: number;
  summary: string;
  contentPreview: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface DocumentChunk {
  id: string;
  ownerId: string;
  docId: string;
  chunkIndex: number;
  text: string;
  createdAt: Date | null;
}

export interface Citation {
  id: string;
  type: 'memory' | 'document';
  title: string;
  excerpt: string;
  category?: string;
  relevanceNote?: string;
  score?: number;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  foundInKnowledge: boolean;
  citations: Citation[];
  createdAt: Date | null;
}

export interface MemorySuggestion {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: MemoryCategory;
  tags: string[];
  reason: string;
  sourceNotePreview: string;
  containsSensitiveInfo: boolean;
  sensitivityNote: string;
  status: SuggestionStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface RetrievalHit {
  id: string;
  sourceId: string;
  type: 'memory' | 'document';
  title: string;
  category?: string;
  snippet: string;
  score: number;
  matchType: 'semantic' | 'keyword' | 'hybrid';
}

export interface ExtractedDocumentPayload {
  name: string;
  mimeType: 'application/pdf' | 'text/plain';
  sizeBytes: number;
  pageCount: number;
  summary: string;
  contentPreview: string;
  chunks: string[];
}

export interface ExtractedSuggestionPayload {
  title: string;
  description: string;
  category: MemoryCategory;
  tags: string[];
  reason: string;
  containsSensitiveInfo: boolean;
  sensitivityNote: string;
}
