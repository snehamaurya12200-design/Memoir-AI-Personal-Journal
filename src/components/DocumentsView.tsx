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
        <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#0F172A] tracking-tight mb-1">
          Documents
        </h1>
        <p className="text-sm text-[#475569]">
          Upload PDF or TXT files to extract readable text, generate a concise summary, and query them with the assistant.
        </p>
      </div>

      {/* Upload Dropzone */}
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
        className={`rounded-3xl border-2 border-dashed p-9 sm:p-11 text-center transition-all memoir-dropzone-surface ${
          dragging
            ? 'border-[#1D5CE5] ring-4 ring-[#DBEAFE]'
            : 'border-[#CBD5E1] hover:border-[#1D5CE5]'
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
        <div className="w-13 h-13 rounded-2xl bg-[#EDF3FF] border border-[#C7DBFF] text-[#1D5CE5] flex items-center justify-center mx-auto mb-4">
          <Upload className="w-5 h-5" />
        </div>
        <h2 className="font-display text-2xl font-medium text-[#0F172A] mb-1.5">
          {uploading ? 'Processing document…' : 'Drop a PDF or TXT file here'}
        </h2>
        <p className="text-sm text-[#475569] mb-6 max-w-md mx-auto">
          {uploading
            ? uploadStage
            : 'Up to 15 MB per file. Readable text is extracted on the server and saved privately to your account.'}
        </p>
        {uploading && (
          <div className="max-w-xs mx-auto mb-5 h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
            <div className="h-full w-1/3 bg-[#1D5CE5] rounded-full animate-memoir-progress" />
          </div>
        )}
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] disabled:opacity-55 rounded-xl transition-colors cursor-pointer shadow-sm"
        >
          {uploading ? 'Extracting…' : 'Choose file'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-sm text-[#9F1239] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 hover:bg-[#FFE4E6] rounded cursor-pointer"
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
            <h2 className="font-display text-2xl font-medium text-[#0F172A]">
              Saved documents
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#1D5CE5] font-semibold">
              {documents.length} {documents.length === 1 ? 'file' : 'files'}
            </span>
          </div>

          {documents.length > 0 && (
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter files…"
                className="w-full pl-8 pr-8 py-2 text-xs bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1D5CE5]/20 focus:border-[#1D5CE5] text-[#0F172A] placeholder:text-[#94A3B8]"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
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
                className="h-28 bg-[#E2E8F0]/60 rounded-2xl animate-pulse"
              />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-10 text-center">
            <p className="text-sm text-[#475569]">
              No documents uploaded yet. Add meeting transcripts, study guides, policies, or research PDFs above.
            </p>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
            <p className="text-sm text-[#475569]">
              No files match “{filterQuery}”.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            {filteredDocs.map((doc) => {
              const confirming = confirmDeleteId === doc.id;
              return (
                <div
                  key={doc.id}
                  className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-xl bg-[#EDF3FF] border border-[#C7DBFF] text-[#1D5CE5] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[15.5px] font-semibold text-[#0F172A] truncate mb-1">
                        {doc.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#1D5CE5] font-semibold mb-2 tabular-nums">
                        <span>{doc.mimeType === 'application/pdf' ? 'PDF' : 'TXT'}</span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-[#64748B] font-normal">{formatBytes(doc.sizeBytes)}</span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-[#64748B] font-normal">
                          {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'}
                        </span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-[#64748B] font-normal">
                          Uploaded {formatFullDate(doc.createdAt)}
                        </span>
                      </div>
                      {doc.summary && (
                        <p className="text-sm text-[#475569] leading-relaxed line-clamp-2">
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
                          className="px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteDocument(doc);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] rounded-lg cursor-pointer"
                        >
                          Confirm remove
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void openPreview(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#334155] bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#475569]" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => onAskDocument(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-[#BFDBFE]" />
                          Ask AI
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-[#BE123C] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[3px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectDoc(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[84vh] bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-memoir-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-medium text-[#0F172A] truncate">
                  {inspectDoc.name}
                </h2>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {inspectDoc.chunkCount} extracted sections · Uploaded{' '}
                  {formatFullDate(inspectDoc.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                className="p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {inspectDoc.summary && (
                <div className="p-4 rounded-xl bg-[#EDF3FF] border border-[#C7DBFF] text-sm text-[#1E293B] leading-relaxed">
                  <span className="block text-xs font-semibold text-[#163E96] mb-1">Summary</span>
                  {inspectDoc.summary}
                </div>
              )}

              {inspectLoading ? (
                <div className="space-y-3">
                  <div className="h-20 bg-[#E2E8F0]/60 rounded-xl animate-pulse" />
                  <div className="h-20 bg-[#E2E8F0]/60 rounded-xl animate-pulse" />
                </div>
              ) : inspectChunks.length === 0 ? (
                <p className="text-sm text-[#475569] whitespace-pre-wrap leading-relaxed">
                  {inspectDoc.contentPreview}
                </p>
              ) : (
                <div className="space-y-5">
                  {inspectChunks.map((chunk) => (
                    <div
                      key={chunk.id}
                      className="pb-5 border-b border-[#E2E8F0] last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-xs font-mono font-semibold text-[#1D5CE5] tabular-nums">
                          Section {chunk.chunkIndex + 1}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyExcerpt(chunk.id, chunk.text)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
                        >
                          {copiedId === chunk.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#0F766E]" />
                              <span className="text-[#0F766E]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-sm text-[#1E293B] whitespace-pre-wrap leading-relaxed">
                        {chunk.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = inspectDoc;
                  setInspectDoc(null);
                  onAskDocument(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1D5CE5] hover:bg-[#1648B8] rounded-xl transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-[#BFDBFE]" />
                Ask assistant about this file
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
