import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  getGeminiClient,
  rankKnowledgeItems,
  extractRetryableMessage,
  type SearchableItem,
} from './server/gemini.ts';
import { processUploadedDocument } from './server/documentParser.ts';
import { LIMITS, sanitizeCategory, sanitizeTags, clampText } from './src/shared/validation.ts';
import { MEMORY_CATEGORIES } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);

// Safe baseline security headers (no X-Frame-Options so AI Studio iframe preview works)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '4mb' }));

// Simple per-IP in-memory rate limiter for AI routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= maxPerMinute) {
      return res.status(429).json({
        error: 'Too many requests in a short period. Please pause briefly and try again.',
      });
    }
    bucket.count += 1;
    next();
  };
}

// Memory-only Multer upload (no disk path traversal risk)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: LIMITS.DOC_SIZE_MAX_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const lower = file.originalname.toLowerCase();
    const allowed =
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'text/plain' ||
      lower.endsWith('.pdf') ||
      lower.endsWith('.txt') ||
      lower.endsWith('.md');
    if (allowed) cb(null, true);
    else cb(new Error('Only PDF and TXT files are supported.'));
  },
});

// Shared Zod schemas for validating incoming API payloads
const MemoryInputSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().min(1).max(LIMITS.MEMORY_TITLE_MAX),
  description: z.string().min(1).max(LIMITS.MEMORY_DESC_MAX),
  category: z.string().max(40).optional(),
  tags: z.array(z.string().max(40)).max(LIMITS.TAG_MAX_COUNT).optional(),
});

const DocChunkInputSchema = z.object({
  id: z.string().min(1).max(128),
  docId: z.string().min(1).max(128),
  docName: z.string().min(1).max(LIMITS.DOC_NAME_MAX),
  text: z.string().min(1).max(LIMITS.DOC_CHUNK_MAX_LENGTH),
});

const RetrieveRequestSchema = z.object({
  query: z.string().min(1).max(600),
  memories: z.array(MemoryInputSchema).max(150).default([]),
  chunks: z.array(DocChunkInputSchema).max(200).default([]),
  topK: z.number().int().min(1).max(24).default(10),
  useSemantic: z.boolean().default(true),
});

const ChatRequestSchema = z.object({
  question: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(16)
    .default([]),
  memories: z.array(MemoryInputSchema).max(150).default([]),
  chunks: z.array(DocChunkInputSchema).max(200).default([]),
  focusDocumentId: z.string().max(128).optional(),
});

const SuggestionsRequestSchema = z.object({
  notes: z.string().min(10).max(16000),
});

// --- Health Check ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'memoir-ai' });
});

// --- Document Extraction Route ---
app.post(
  '/api/documents/extract',
  aiRateLimit(15),
  (req, res, next) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'File upload rejected.';
        return res.status(400).json({ error: message });
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a PDF or TXT file to upload.' });
      }
      const extracted = await processUploadedDocument(
        req.file.originalname,
        req.file.mimetype,
        req.file.buffer
      );
      return res.json(extracted);
    } catch (error) {
      const { status, message } = extractRetryableMessage(error);
      return res.status(status).json({ error: message });
    }
  }
);

// --- Smart Semantic Retrieval Route ---
app.post('/api/retrieve', aiRateLimit(40), async (req: Request, res: Response) => {
  const parsed = RetrieveRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid search payload.', details: parsed.error.flatten() });
  }

  try {
    const { query, memories, chunks, topK, useSemantic } = parsed.data;
    const pool: SearchableItem[] = [
      ...memories.map((m) => ({
        id: `memory:${m.id}`,
        sourceId: m.id,
        type: 'memory' as const,
        title: m.title,
        category: m.category,
        text: `${m.description}${m.tags && m.tags.length ? `\nTags: ${m.tags.join(', ')}` : ''}`,
      })),
      ...chunks.map((c) => ({
        id: `chunk:${c.id}`,
        sourceId: c.docId,
        type: 'document' as const,
        title: c.docName,
        text: c.text,
      })),
    ];

    const { results, semanticUsed } = await rankKnowledgeItems(query, pool, topK, useSemantic);

    // Filter out clearly irrelevant results when semantic search isn't active
    const filtered = results.filter((r) => (semanticUsed ? r.score >= 0.28 : r.score > 0));

    return res.json({
      semanticUsed,
      results: filtered.map((r) => ({
        id: r.id,
        sourceId: r.sourceId,
        type: r.type,
        title: r.title,
        category: r.category,
        snippet: r.text.slice(0, 320),
        score: r.score,
        matchType: r.matchType,
      })),
    });
  } catch (error) {
    const { status, message } = extractRetryableMessage(error);
    return res.status(status).json({ error: message });
  }
});

// --- Conversational AI Memory Assistant Route ---
app.post('/api/assistant/chat', aiRateLimit(25), async (req: Request, res: Response) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid chat request.', details: parsed.error.flatten() });
  }

  try {
    const { question, history, memories, chunks, focusDocumentId } = parsed.data;

    // Prioritize focused document chunks if the user launched chat from a specific document
    const filteredChunks = focusDocumentId
      ? chunks.filter((c) => c.docId === focusDocumentId)
      : chunks;

    const pool: SearchableItem[] = [
      ...(focusDocumentId
        ? []
        : memories.map((m) => ({
            id: `memory:${m.id}`,
            sourceId: m.id,
            type: 'memory' as const,
            title: m.title,
            category: m.category,
            text: `${m.description}${m.tags && m.tags.length ? `\nTags: ${m.tags.join(', ')}` : ''}`,
          }))),
      ...filteredChunks.map((c) => ({
        id: `chunk:${c.id}`,
        sourceId: c.docId,
        type: 'document' as const,
        title: c.docName,
        text: c.text,
      })),
    ];

    if (pool.length === 0) {
      return res.json({
        answer:
          "I couldn't find any saved memories or uploaded documents to search yet. Add a memory card or upload a document, then ask again.",
        foundInKnowledge: false,
        citations: [],
        semanticUsed: false,
      });
    }

    const { results: ranked, semanticUsed } = await rankKnowledgeItems(question, pool, 8, true);
    const topSources = ranked.filter((item) => (semanticUsed ? item.score >= 0.22 : item.score > 0));
    const effectiveSources = topSources.length > 0 ? topSources : ranked.slice(0, 4);

    // Assign stable short ref IDs ([S1], [S2], ...) so Gemini explicitly cites exact real items
    const refMap = new Map<string, (typeof effectiveSources)[number]>();
    const contextBlocks = effectiveSources.map((src, idx) => {
      const refId = `S${idx + 1}`;
      refMap.set(refId, src);
      const label = src.type === 'memory' ? `Memory (${src.category || 'General'})` : 'Document Excerpt';
      return `[${refId}] ${label} — "${src.title}"\n${src.text.slice(0, 1600)}`;
    });

    const recentHistory = history
      .slice(-8)
      .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content.slice(0, 1200)}`)
      .join('\n\n');

    const systemInstruction = `You are Memoir AI, a calm, trustworthy personal memory assistant.
Your strict grounding rules:
1. Answer the user's question using ONLY the retrieved saved memories and document excerpts provided below.
2. NEVER invent facts, dates, names, or advice that is not present in the provided sources.
3. If the answer cannot be found in the saved information, set "foundInKnowledge" to false and clearly explain that it wasn't found in the user's saved memories or documents (with an empty "citedRefs" array).
4. When the answer IS supported by the sources, set "foundInKnowledge" to true and include every supporting source ref ID (such as "S1", "S2") in "citedRefs" along with a brief "relevanceNote" explaining how it supports the answer.
5. Keep your tone clear, concise, warm, and well-structured.`;

    const promptText = `${recentHistory ? `Recent conversation:\n${recentHistory}\n\n` : ''}Retrieved knowledge sources:\n\n${contextBlocks.join('\n\n---\n\n')}\n\nUser question: ${question}`;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: promptText,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: {
              type: 'string',
              description: 'Clear, helpful response grounded strictly in the retrieved sources.',
            },
            foundInKnowledge: {
              type: 'boolean',
              description: 'True only if the answer is directly supported by the retrieved sources.',
            },
            citedRefs: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  refId: { type: 'string', description: 'Exact ref ID like S1 or S2.' },
                  relevanceNote: {
                    type: 'string',
                    description: 'Short phrase explaining what this source supports.',
                  },
                },
                required: ['refId', 'relevanceNote'],
              },
            },
          },
          required: ['answer', 'foundInKnowledge', 'citedRefs'],
        },
      },
    });

    const rawJson = (interaction.output_text || '{}').trim();
    let modelPayload: {
      answer?: string;
      foundInKnowledge?: boolean;
      citedRefs?: Array<{ refId: string; relevanceNote: string }>;
    };

    try {
      modelPayload = JSON.parse(rawJson);
    } catch {
      modelPayload = {
        answer: rawJson || "I couldn't generate a structured response from your saved knowledge.",
        foundInKnowledge: false,
        citedRefs: [],
      };
    }

    const foundInKnowledge = Boolean(modelPayload.foundInKnowledge);
    const seenCitationIds = new Set<string>();
    const citations = [];

    if (foundInKnowledge && Array.isArray(modelPayload.citedRefs)) {
      for (const ref of modelPayload.citedRefs) {
        const matched = refMap.get(String(ref.refId || '').trim());
        if (!matched) continue;
        const dedupeKey = `${matched.type}:${matched.sourceId}`;
        if (seenCitationIds.has(dedupeKey)) continue;
        seenCitationIds.add(dedupeKey);
        citations.push({
          id: matched.sourceId,
          type: matched.type,
          title: matched.title,
          category: matched.category,
          excerpt: matched.text.slice(0, 260),
          relevanceNote: clampText(ref.relevanceNote, 200),
          score: matched.score,
        });
        if (citations.length >= LIMITS.CITATION_MAX_COUNT) break;
      }
    }

    return res.json({
      answer: clampText(modelPayload.answer, LIMITS.MSG_CONTENT_MAX) ||
        "I couldn't find an answer to that in your saved memories or documents.",
      foundInKnowledge,
      citations,
      semanticUsed,
    });
  } catch (error) {
    const { status, message } = extractRetryableMessage(error);
    return res.status(status).json({ error: message });
  }
});

// --- AI Memory Suggestions Route ---
app.post('/api/suggestions/extract', aiRateLimit(20), async (req: Request, res: Response) => {
  const parsed = SuggestionsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Please paste at least 10 characters of notes to analyze.',
    });
  }

  try {
    const { notes } = parsed.data;
    const ai = getGeminiClient();

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You extract worthwhile personal knowledge memory cards from raw notes or text.
Rules:
1. Extract 1 to 6 concise, high-value, distinct facts, decisions, insights, project milestones, references, or action items. Skip filler and greetings.
2. Assign each suggestion one category strictly from: ${MEMORY_CATEGORIES.join(', ')}.
3. Inspect carefully for sensitive information (passwords, API keys, tokens, SSNs, bank/card numbers, medical IDs, private credentials). If present, set "containsSensitiveInfo": true, explain clearly in "sensitivityNote", and redact raw secrets from "description" (replace with [REDACTED]) so nothing sensitive is ever carelessly saved.
4. Keep titles crisp (3–8 words) and descriptions self-contained and clearly written so they remain useful months later.`,
      input: `Analyze these notes and suggest structured memory cards:\n\n${notes}`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            suggestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  category: { type: 'string' },
                  tags: { type: 'array', items: { type: 'string' } },
                  reason: { type: 'string', description: 'Why this item is worth remembering.' },
                  containsSensitiveInfo: { type: 'boolean' },
                  sensitivityNote: { type: 'string' },
                },
                required: [
                  'title',
                  'description',
                  'category',
                  'tags',
                  'reason',
                  'containsSensitiveInfo',
                  'sensitivityNote',
                ],
              },
            },
          },
          required: ['suggestions'],
        },
      },
    });

    const raw = (interaction.output_text || '{}').trim();
    const data = JSON.parse(raw) as { suggestions?: Array<Record<string, unknown>> };
    const cleanSuggestions = (Array.isArray(data.suggestions) ? data.suggestions : [])
      .slice(0, 6)
      .map((s) => ({
        title: clampText(s.title, LIMITS.MEMORY_TITLE_MAX) || 'Untitled memory',
        description: clampText(s.description, LIMITS.SUGGESTION_DESC_MAX),
        category: sanitizeCategory(s.category),
        tags: sanitizeTags(s.tags),
        reason: clampText(s.reason, LIMITS.SUGGESTION_REASON_MAX),
        containsSensitiveInfo: Boolean(s.containsSensitiveInfo),
        sensitivityNote: clampText(s.sensitivityNote, LIMITS.SENSITIVITY_NOTE_MAX),
      }))
      .filter((s) => s.description.length > 0);

    return res.json({ suggestions: cleanSuggestions });
  } catch (error) {
    const { status, message } = extractRetryableMessage(error);
    return res.status(status).json({ error: message });
  }
});

// JSON error fallback for API routes
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Unexpected API error.';
  res.status(500).json({ error: message });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Memoir AI server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Memoir AI server:', err);
  process.exit(1);
});
