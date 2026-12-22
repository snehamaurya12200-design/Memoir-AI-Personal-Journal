import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Eye, FileText, MessageSquare, Search, Trash2, Upload, X } from 'lucide-react';
import type { DocumentChunk, DocumentRecord } from '../shared/types.ts';
import { formatBytes, formatFullDate, LIMITS } from '../shared/validation.ts';
import { uploadAndExtractDocument } from '../lib/api.ts';

interface DocumentsViewProps {
  documents: DocumentRecord[];
  loading: boolean;
  onDocumentUploaded: (extracted: Awaited<ReturnType<typeof uploadAndExtractDocument>>) => Promise<void>;
  onDeleteDocument: (doc: DocumentRecord) => Promise<void>;
  onAskDocument: (doc: DocumentRecord) => void;
  onLoadChunks: (docId: string) => Promise<DocumentChunk[]>;
  initialInspectDocId?: string | null;
  onClearInspectDocId?: () => void;
}

export function DocumentsView({
  documents,
  loading,
  onDocumentUploaded,
  onDeleteDocument,
  onAskDocument,
  onLoadChunks,
  initialInspectDocId,
  onClearInspectDocId,
}: DocumentsViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inspectDoc, setInspectDoc] = useState<DocumentRecord | null>(null);
  const [inspectChunks, setInspectChunks] = useState<DocumentChunk[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!initialInspectDocId) return;
    const match = documents.find((d) => d.id === initialInspectDocId);
    if (match) {
      void openPreview(match);
      onClearInspectDocId?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialInspectDocId, documents]);

  useEffect(() => {
    if (!inspectDoc) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setInspectDoc(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectDoc]);

  const filteredDocs = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.summary || '').toLowerCase().includes(q)
    );
  }, [documents, filterQuery]);

  async function processFile(file: File) {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.txt') && !lower.endsWith('.md')) {
      setError('Please upload a PDF (.pdf) or plain text (.txt / .md) file.');
      return;
    }
    if (file.size > LIMITS.DOC_SIZE_MAX_BYTES) {
      setError(`File exceeds the ${formatBytes(LIMITS.DOC_SIZE_MAX_BYTES)} limit.`);
      return;
    }

    setUploading(true);
    setError(null);
    setUploadStage(`Extracting readable text from ${file.name}…`);
    try {
      const extracted = await uploadAndExtractDocument(file);
      setUploadStage('Saving document and searchable excerpts…');
      await onDocumentUploaded(extracted);
      setUploadStage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process this document.');
      setUploadStage('');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function openPreview(docRecord: DocumentRecord) {
    setInspectDoc(docRecord);
    setInspectLoading(true);
    setInspectChunks([]);
    try {
      const loaded = await onLoadChunks(docRecord.id);
      setInspectChunks(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load document excerpts.');
    } finally {
      setInspectLoading(false);
    }
  }

  async function handleCopyExcerpt(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard may be unavailable
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#344C3B] tracking-tight mb-1">
          Documents
        </h1>
        <p className="text-sm text-[#57524C]">
          Upload PDF or TXT files to extract readable text, generate a concise summary, and query them with the assistant.
        </p>
      </div>

      {/* Atmospheric Botanical Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void processFile(file);
        }}
        className={`rounded-3xl border border-dashed p-9 sm:p-11 text-center transition-all memoir-dropzone-surface ${
          dragging
            ? 'border-[#344C3B] ring-4 ring-[#879B83]/25'
            : 'border-[#879B83] hover:border-[#344C3B]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,.md,application/pdf,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void processFile(file);
          }}
        />
        <div className="w-13 h-13 rounded-2xl bg-[#344C3B] text-[#F1DFDA] flex items-center justify-center mx-auto mb-4 shadow-[0_10px_24px_-12px_rgba(52,76,59,0.55)]">
          <Upload className="w-5 h-5" />
        </div>
        <h2 className="font-display text-2xl font-medium text-[#344C3B] mb-1.5">
          {uploading ? 'Processing document…' : 'Drop a PDF or TXT file here'}
        </h2>
        <p className="text-sm text-[#57524C] mb-6 max-w-md mx-auto">
          {uploading
            ? uploadStage
            : 'Up to 15 MB per file. Readable text is extracted on the server and saved privately to your account.'}
        </p>
        {uploading && (
          <div className="max-w-xs mx-auto mb-5 h-1.5 rounded-full bg-[#E5DDD2] overflow-hidden">
            <div className="h-full w-1/3 bg-[#344C3B] rounded-full animate-memoir-progress" />
          </div>
        )}
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="px-6 py-2.5 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] disabled:opacity-55 rounded-xl transition-colors cursor-pointer shadow-sm"
        >
          {uploading ? 'Extracting…' : 'Choose file'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#F1DFDA] border border-[#D5A6A1] text-sm text-[#6E3B36] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 hover:bg-[#E7CBC3] rounded cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Documents List */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-2xl font-medium text-[#344C3B]">
              Saved documents
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#6B5F52]">
              {documents.length} {documents.length === 1 ? 'file' : 'files'}
            </span>
          </div>

          {documents.length > 0 && (
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#4E634B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter files…"
                className="w-full pl-8 pr-8 py-2 text-xs bg-[#F3EEE7] border border-[#A99B8C]/42 rounded-xl focus:outline-none focus:border-[#344C3B] text-[#333632] placeholder:text-[#6B5F52]"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#6B5F52] hover:text-[#344C3B] cursor-pointer"
                  aria-label="Clear filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-28 bg-[#E7EDE5] rounded-2xl animate-pulse"
              />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="bg-[#F3EEE7] border border-[#A99B8C]/38 rounded-2xl p-10 text-center">
            <p className="text-sm text-[#57524C]">
              No documents uploaded yet. Add meeting transcripts, study guides, policies, or research PDFs above.
            </p>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="bg-[#F3EEE7] border border-[#A99B8C]/38 rounded-2xl p-8 text-center">
            <p className="text-sm text-[#57524C]">
              No files match “{filterQuery}”.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#A99B8C]/28 bg-[#F3EEE7] border border-[#A99B8C]/40 rounded-2xl overflow-hidden">
            {filteredDocs.map((doc) => {
              const confirming = confirmDeleteId === doc.id;
              return (
                <div
                  key={doc.id}
                  className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-[#FAF8F4] transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-xl bg-[#344C3B] text-[#F1DFDA] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[15.5px] font-semibold text-[#333632] truncate mb-1">
                        {doc.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4E634B] font-medium mb-2 tabular-nums">
                        <span>{doc.mimeType === 'application/pdf' ? 'PDF' : 'TXT'}</span>
                        <span aria-hidden="true" className="text-[#A99B8C]">·</span>
                        <span className="text-[#6B5F52] font-normal">{formatBytes(doc.sizeBytes)}</span>
                        <span aria-hidden="true" className="text-[#A99B8C]">·</span>
                        <span className="text-[#6B5F52] font-normal">
                          {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'}
                        </span>
                        <span aria-hidden="true" className="text-[#A99B8C]">·</span>
                        <span className="text-[#6B5F52] font-normal">
                          Uploaded {formatFullDate(doc.createdAt)}
                        </span>
                      </div>
                      {doc.summary && (
                        <p className="text-sm text-[#57524C] leading-relaxed line-clamp-2">
                          {doc.summary}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-[#57524C] hover:bg-[#E8E0D5] rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteDocument(doc);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-[#FAF8F4] bg-[#854B45] hover:bg-[#6E3B36] rounded-lg cursor-pointer"
                        >
                          Confirm remove
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void openPreview(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#333632] bg-[#FAF8F4] hover:bg-[#E8E0D5] border border-[#A99B8C]/40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#4E634B]" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => onAskDocument(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#344C3B] bg-[#DCE5D9] hover:bg-[#C9D7C5] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Ask AI
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          className="p-1.5 rounded-lg text-[#6B5F52] hover:text-[#854B45] hover:bg-[#F1DFDA] transition-colors cursor-pointer"
                          aria-label={`Remove ${doc.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Extracted Text Preview Modal */}
      {inspectDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26392C]/45 backdrop-blur-[3px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectDoc(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[84vh] bg-[#FAF8F4] border border-[#A99B8C]/45 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-memoir-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 memoir-forest-surface flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-medium text-[#FAF8F4] truncate">
                  {inspectDoc.name}
                </h2>
                <p className="text-xs text-[#DCE5D9] tabular-nums">
                  {inspectDoc.chunkCount} extracted sections · Uploaded{' '}
                  {formatFullDate(inspectDoc.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="p-2 rounded-lg text-[#DCE5D9] hover:text-[#FAF8F4] hover:bg-[#FAF8F4]/15 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {inspectDoc.summary && (
                <div className="p-4 rounded-xl memoir-sage-surface border border-[#879B83]/40 text-sm text-[#333632] leading-relaxed">
                  <span className="block text-xs font-semibold text-[#344C3B] mb-1">Summary</span>
                  {inspectDoc.summary}
                </div>
              )}

              {inspectLoading ? (
                <div className="space-y-3">
                  <div className="h-20 bg-[#F3EEE7] rounded-xl animate-pulse" />
                  <div className="h-20 bg-[#F3EEE7] rounded-xl animate-pulse" />
                </div>
              ) : inspectChunks.length === 0 ? (
                <p className="text-sm text-[#57524C] whitespace-pre-wrap leading-relaxed">
                  {inspectDoc.contentPreview}
                </p>
              ) : (
                <div className="space-y-5">
                  {inspectChunks.map((chunk) => (
                    <div
                      key={chunk.id}
                      className="pb-5 border-b border-[#A99B8C]/28 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-xs font-mono font-medium text-[#4E634B] tabular-nums">
                          Section {chunk.chunkIndex + 1}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyExcerpt(chunk.id, chunk.text)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B5F52] hover:text-[#344C3B] transition-colors cursor-pointer"
                        >
                          {copiedId === chunk.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#344C3B]" />
                              <span className="text-[#344C3B]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-sm text-[#333632] whitespace-pre-wrap leading-relaxed">
                        {chunk.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-[#A99B8C]/30 bg-[#F3EEE7] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = inspectDoc;
                  setInspectDoc(null);
                  onAskDocument(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-[#F1DFDA]" />
                Ask assistant about this file
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
