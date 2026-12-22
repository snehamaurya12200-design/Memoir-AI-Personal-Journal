import { PDFParse } from 'pdf-parse';
import { getGeminiClient } from './gemini.ts';
import { LIMITS } from '../src/shared/validation.ts';
import type { ExtractedDocumentPayload } from '../src/shared/types.ts';

function normalizeExtractedText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function chunkText(
  text: string,
  targetSize = 1400,
  overlap = 200,
  maxChunks = LIMITS.DOC_CHUNK_MAX_COUNT
): string[] {
  const clean = normalizeExtractedText(text);
  if (!clean) return [];
  if (clean.length <= targetSize) return [clean.slice(0, LIMITS.DOC_CHUNK_MAX_LENGTH)];

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < clean.length && chunks.length < maxChunks) {
    let end = Math.min(cursor + targetSize, clean.length);
    if (end < clean.length) {
      const lastParagraph = clean.lastIndexOf('\n\n', end);
      const lastSentence = clean.lastIndexOf('. ', end);
      if (lastParagraph > cursor + targetSize * 0.55) {
        end = lastParagraph;
      } else if (lastSentence > cursor + targetSize * 0.6) {
        end = lastSentence + 1;
      }
    }

    const piece = clean.slice(cursor, end).trim().slice(0, LIMITS.DOC_CHUNK_MAX_LENGTH);
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    cursor = Math.max(cursor + 1, end - overlap);
  }

  return chunks;
}

function isPdfBuffer(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

async function extractPdfTextWithFallback(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  let extractedText = '';
  let pageCount = 1;

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    extractedText = normalizeExtractedText(result.text || '');
    pageCount = Math.min(
      LIMITS.DOC_PAGE_MAX,
      Math.max(1, result.total || result.pages?.length || 1)
    );
  } catch (err) {
    console.warn('PDFParse failed, attempting Gemini document extraction:', err);
  } finally {
    await parser.destroy().catch(() => {});
  }

  // Fallback to Gemini multimodal PDF reading for scanned/image-based PDFs
  if (extractedText.length < 40 && buffer.length <= 8 * 1024 * 1024) {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: buffer.toString('base64'),
        },
        {
          type: 'text',
          text: 'Extract all readable text faithfully from this PDF document. Preserve headings, lists, and paragraph breaks. Do not add commentary.',
        },
      ],
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const ocrText = normalizeExtractedText(interaction.output_text || '');
    if (ocrText.length > extractedText.length) {
      extractedText = ocrText;
    }
  }

  return { text: extractedText, pageCount };
}

async function summarizeDocumentText(name: string, text: string): Promise<string> {
  if (!text.trim()) return 'No readable text could be extracted from this file.';
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Summarize the uploaded document in 2 concise, neutral sentences capturing its key topic and practical takeaways. Plain prose only.',
      input: `Document name: ${name}\n\nExcerpt:\n${text.slice(0, 6500)}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    return (interaction.output_text || '').trim().slice(0, LIMITS.DOC_SUMMARY_MAX);
  } catch (err) {
    console.warn('Summary generation skipped:', err);
    return text.slice(0, 220).replace(/\s+/g, ' ').trim() + (text.length > 220 ? '…' : '');
  }
}

export async function processUploadedDocument(
  fileName: string,
  mimeType: string,
  buffer: Buffer
): Promise<ExtractedDocumentPayload> {
  const safeName = fileName.replace(/[\\/\0]/g, '_').trim().slice(0, LIMITS.DOC_NAME_MAX) || 'document';
  const lowerName = safeName.toLowerCase();

  let detectedMime: 'application/pdf' | 'text/plain';
  let text = '';
  let pageCount = 1;

  if (mimeType === 'application/pdf' || lowerName.endsWith('.pdf')) {
    if (!isPdfBuffer(buffer)) {
      throw new Error('The uploaded file does not appear to be a valid PDF.');
    }
    detectedMime = 'application/pdf';
    const pdfResult = await extractPdfTextWithFallback(buffer);
    text = pdfResult.text;
    pageCount = pdfResult.pageCount;
  } else if (mimeType === 'text/plain' || lowerName.endsWith('.txt') || lowerName.endsWith('.md')) {
    detectedMime = 'text/plain';
    text = normalizeExtractedText(buffer.toString('utf-8'));
    pageCount = Math.max(1, Math.ceil(text.length / 2800));
  } else {
    throw new Error('Only PDF and plain text (.txt) files are supported.');
  }

  if (!text || text.length < 2) {
    throw new Error('No readable text was found inside this document.');
  }

  const chunks = chunkText(text);
  const summary = await summarizeDocumentText(safeName, text);

  return {
    name: safeName,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
    pageCount: Math.min(LIMITS.DOC_PAGE_MAX, pageCount),
    summary,
    contentPreview: text.slice(0, LIMITS.DOC_PREVIEW_MAX),
    chunks,
  };
}
