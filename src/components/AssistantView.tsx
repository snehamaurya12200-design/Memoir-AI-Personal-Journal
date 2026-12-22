import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  FileText,
  History,
  Info,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  Citation,
  Conversation,
  DocumentRecord,
  MemoryCard,
} from '../shared/types.ts';
import { formatRelativeDate } from '../shared/validation.ts';

interface AssistantViewProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  messages: ChatMessage[];
  memories: MemoryCard[];
  documents: DocumentRecord[];
  sending: boolean;
  error: string | null;
  focusDocument: DocumentRecord | null;
  pendingQuickPrompt: string | null;
  storeChatHistory: boolean;
  onClearQuickPrompt: () => void;
  onClearFocusDocument: () => void;
  onSelectConversation: (convId: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (convId: string) => void;
  onSendMessage: (question: string) => Promise<void>;
  onOpenCitation: (citation: Citation) => void;
}

export function AssistantView({
  conversations,
  activeConversationId,
  messages,
  memories,
  documents,
  sending,
  error,
  focusDocument,
  pendingQuickPrompt,
  storeChatHistory,
  onClearQuickPrompt,
  onClearFocusDocument,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onSendMessage,
  onOpenCitation,
}: AssistantViewProps) {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    if (pendingQuickPrompt && !sending) {
      const q = pendingQuickPrompt;
      onClearQuickPrompt();
      void onSendMessage(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuickPrompt]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = input.trim();
    if (!q || sending) return;
    setInput('');
    await onSendMessage(q);
  }

  async function handleCopyAnswer(msg: ChatMessage) {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === msg.id ? null : prev));
      }, 2000);
    } catch {
      // Clipboard may be unavailable
    }
  }

  const starterPrompts = React.useMemo(() => {
    if (focusDocument) {
      return [
        `Summarize the key points in ${focusDocument.name}`,
        `What action items or deadlines appear in ${focusDocument.name}?`,
        `List important facts mentioned in ${focusDocument.name}`,
      ];
    }
    const prompts: string[] = [];
    if (memories.length > 0) {
      prompts.push(`What do I have saved about "${memories[0].title}"?`);
      prompts.push('Summarize my most recent work and project notes');
    } else {
      prompts.push('What is saved in my personal archive right now?');
    }
    if (documents.length > 0) {
      prompts.push(`What are the main takeaways from ${documents[0].name}?`);
    } else {
      prompts.push('How do my saved memories connect by topic?');
    }
    return prompts;
  }, [focusDocument, memories, documents]);

  function renderConversationList(onPicked?: () => void) {
    return (
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {!storeChatHistory && (
          <div className="px-3 py-2.5 mb-2 rounded-xl bg-[#F1DFDA] border border-[#D5A6A1]/60 text-xs text-[#6E3B36] leading-relaxed">
            Chat history saving is paused in Settings. Messages stay only for this session.
          </div>
        )}
        {conversations.length === 0 ? (
          <p className="px-3 py-8 text-xs text-[#6B5F52] text-center leading-relaxed">
            Your past conversations will appear here.
          </p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-1 rounded-xl px-3 py-2.5 transition-all ${
                  active
                    ? 'bg-[#344C3B] text-[#FAF8F4] shadow-sm'
                    : 'text-[#333632] hover:bg-[#F3EEE7]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    onPicked?.();
                  }}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <p className="text-sm font-medium truncate">{conv.title}</p>
                  <p
                    className={`text-[11px] tabular-nums mt-0.5 ${
                      active ? 'text-[#DCE5D9]' : 'text-[#6B5F52]'
                    }`}
                  >
                    {formatRelativeDate(conv.updatedAt)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteConversation(conv.id)}
                  className={`p-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 rounded-lg transition-opacity cursor-pointer ${
                    active
                      ? 'text-[#F1DFDA] hover:bg-[#FAF8F4]/15'
                      : 'text-[#6B5F52] hover:text-[#854B45]'
                  }`}
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-8.5rem)] min-h-[540px] bg-[#FAF8F4] border border-[#879B83]/42 rounded-3xl overflow-hidden flex shadow-[0_20px_54px_-28px_rgba(38,57,44,0.28)]">
      {/* Desktop Conversations Rail — Warm Cream/Taupe */}
      <aside className="hidden md:flex w-68 shrink-0 flex-col border-r border-[#A99B8C]/32 bg-[#EAE4DB]">
        <div className="p-3.5 border-b border-[#A99B8C]/28">
          <button
            type="button"
            onClick={onNewConversation}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4 text-[#F1DFDA]" />
            New conversation
          </button>
        </div>
        {renderConversationList()}
      </aside>

      {/* Mobile History Drawer */}
      {mobileHistoryOpen && (
        <div
          className="md:hidden absolute inset-0 z-20 bg-[#26392C]/35 backdrop-blur-[2px]"
          onClick={() => setMobileHistoryOpen(false)}
        >
          <div
            className="w-72 max-w-[85%] h-full bg-[#EAE4DB] border-r border-[#A99B8C]/40 flex flex-col animate-memoir-drawer-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#A99B8C]/30 flex items-center justify-between">
              <span className="font-display text-base font-medium text-[#344C3B]">
                Conversations
              </span>
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(false)}
                className="p-1 text-[#57524C] hover:text-[#344C3B] cursor-pointer"
                aria-label="Close history"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[#A99B8C]/25">
              <button
                type="button"
                onClick={() => {
                  onNewConversation();
                  setMobileHistoryOpen(false);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold text-[#FAF8F4] bg-[#344C3B] rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#F1DFDA]" />
                New conversation
              </button>
            </div>
            {renderConversationList(() => setMobileHistoryOpen(false))}
          </div>
        </div>
      )}

      {/* Main Botanical Reading Room Chat Pane */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sage-Tinted Assistant Sub-Header */}
        <div className="px-5 py-3.5 border-b border-[#879B83]/32 flex items-center justify-between gap-3 memoir-sage-surface">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#344C3B] text-[#F1DFDA] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-medium text-[#344C3B] leading-tight whitespace-nowrap">
                Memory Assistant
              </h1>
              <span className="hidden sm:block text-[11px] text-[#4E634B] truncate tabular-nums">
                Grounded in {memories.length} {memories.length === 1 ? 'memory' : 'memories'} ·{' '}
                {documents.length} {documents.length === 1 ? 'document' : 'documents'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#344C3B] bg-[#FAF8F4] border border-[#879B83]/35 rounded-lg cursor-pointer"
              aria-label="Conversation history"
            >
              <History className="w-3.5 h-3.5" />
              History
            </button>
            <button
              type="button"
              onClick={onNewConversation}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#FAF8F4] bg-[#344C3B] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
        </div>

        {/* Focused Document Context Strip */}
        {focusDocument && (
          <div className="px-5 py-2.5 bg-[#344C3B] text-[#FAF8F4] flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-3.5 h-3.5 shrink-0 text-[#D5A6A1]" />
              <span className="truncate">
                Focused on document: <strong className="font-semibold">{focusDocument.name}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onClearFocusDocument}
              className="p-1 hover:bg-[#FAF8F4]/15 rounded-md cursor-pointer shrink-0 transition-colors"
              aria-label="Clear document focus"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Messages Stream */}
        <div
          className={`flex-1 overflow-y-auto px-5 sm:px-8 py-6 space-y-6 ${
            messages.length === 0 ? 'memoir-chat-empty-wash' : ''
          }`}
        >
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center max-w-lg mx-auto text-center py-8">
              <div className="w-14 h-14 rounded-2xl bg-[#344C3B] text-[#F1DFDA] flex items-center justify-center mb-5 shadow-[0_12px_28px_-12px_rgba(52,76,59,0.5)]">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h2 className="font-display text-3xl font-medium text-[#344C3B] mb-2.5">
                Ask your saved knowledge
              </h2>
              <p className="text-sm text-[#57524C] leading-relaxed mb-7">
                Memoir AI retrieves relevant memories and document excerpts before answering, shows every supporting source, and clearly tells you when something isn’t in your archive.
              </p>
              <div className="w-full space-y-2.5">
                {starterPrompts.map((prompt, idx) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void onSendMessage(prompt)}
                    className={`w-full text-left px-4 py-3.5 text-sm font-medium rounded-xl border transition-all cursor-pointer ${
                      idx === 1
                        ? 'bg-[#F1DFDA]/80 hover:bg-[#F1DFDA] border-[#D5A6A1]/65 text-[#5E3531]'
                        : 'bg-[#F3EEE7] hover:bg-[#E7EDE5] border-[#A99B8C]/40 hover:border-[#879B83] text-[#333632]'
                    }`}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[80%] ${
                    msg.role === 'user'
                      ? 'bg-[#344C3B] text-[#FAF8F4] rounded-2xl rounded-br-sm px-4.5 py-3 shadow-[0_6px_18px_-10px_rgba(38,57,44,0.55)]'
                      : 'w-full space-y-3'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      <div className="bg-gradient-to-br from-[#F3EEE7] to-[#E7EDE5] border border-[#879B83]/38 rounded-2xl rounded-bl-sm px-5 py-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              msg.foundInKnowledge ? 'text-[#344C3B]' : 'text-[#854B45]'
                            }`}
                          >
                            <Sparkles className="w-3 h-3" />
                            {msg.foundInKnowledge
                              ? msg.citations.length > 0
                                ? 'Verified from archive'
                                : 'Memoir AI'
                              : 'Not found in archive'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyAnswer(msg)}
                            className="inline-flex items-center gap-1 text-[#4E634B] hover:text-[#344C3B] transition-colors cursor-pointer"
                            aria-label="Copy answer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#344C3B]" />
                                <span className="font-medium text-[#344C3B]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="text-[14.5px] text-[#333632] leading-[1.74] whitespace-pre-wrap">
                          {msg.content}
                        </div>
                      </div>

                      {!msg.foundInKnowledge && (
                        <div className="flex items-start gap-2.5 text-xs text-[#6E3B36] bg-[#F1DFDA]/85 border border-[#D5A6A1]/65 rounded-xl px-3.5 py-2.5">
                          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#854B45]" />
                          <span>
                            This answer could not be confirmed from your saved memories or uploaded documents.
                          </span>
                        </div>
                      )}

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="pt-0.5 space-y-2">
                          <p className="text-xs font-semibold text-[#4E634B] px-1 tabular-nums">
                            Supporting sources ({msg.citations.length})
                          </p>
                          <div className="grid sm:grid-cols-2 gap-2.5">
                            {msg.citations.map((cit, idx) => {
                              const isDoc = cit.type === 'document';
                              return (
                                <button
                                  key={`${cit.type}-${cit.id}-${idx}`}
                                  type="button"
                                  onClick={() => onOpenCitation(cit)}
                                  className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
                                    isDoc
                                      ? 'bg-[#E7EDE5] hover:bg-[#DCE5D9] border-[#879B83]/45'
                                      : 'bg-[#F7ECE8] hover:bg-[#F1DFDA] border-[#D5A6A1]/55'
                                  }`}
                                >
                                  <div
                                    className={`flex items-center gap-1.5 text-[11px] font-semibold mb-1 ${
                                      isDoc ? 'text-[#344C3B]' : 'text-[#854B45]'
                                    }`}
                                  >
                                    {isDoc ? (
                                      <FileText className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <BookOpen className="w-3 h-3 shrink-0" />
                                    )}
                                    <span className="truncate">
                                      {isDoc
                                        ? 'Document'
                                        : cit.category === 'Important'
                                          ? 'Important information'
                                          : cit.category || 'Memory'}
                                    </span>
                                  </div>
                                  <p className="text-xs font-semibold text-[#333632] truncate mb-0.5">
                                    {cit.title}
                                  </p>
                                  <p className="text-[11px] text-[#57524C] line-clamp-2 leading-relaxed">
                                    {cit.relevanceNote || cit.excerpt}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="memoir-sage-surface border border-[#879B83]/40 rounded-2xl rounded-bl-sm px-5 py-4 space-y-2.5 min-w-[270px]">
                <p className="text-xs font-semibold text-[#344C3B]">
                  Searching your archive & composing answer…
                </p>
                <div className="h-1.5 w-full bg-[#DCE5D9] rounded-full overflow-hidden">
                  <div className="h-full w-1/3 bg-[#344C3B] rounded-full animate-memoir-progress" />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-[#F1DFDA] border border-[#D5A6A1] text-sm text-[#6E3B36]">
              {error}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form onSubmit={handleSubmit} className="p-4 border-t border-[#A99B8C]/30 bg-[#F3EEE7]">
          <div className="flex items-end gap-2 bg-[#FAF8F4] border border-[#A99B8C]/45 focus-within:border-[#344C3B] focus-within:ring-2 focus-within:ring-[#879B83]/35 rounded-xl p-2 transition-all shadow-sm">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit(e);
                }
              }}
              placeholder={
                focusDocument
                  ? `Ask about ${focusDocument.name}…`
                  : 'Ask a question about your saved memories or documents…'
              }
              className="flex-1 bg-transparent px-2.5 py-2 text-sm text-[#333632] placeholder:text-[#6B5F52] focus:outline-none resize-none max-h-32"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="w-9 h-9 rounded-lg bg-[#344C3B] hover:bg-[#26392C] disabled:opacity-35 text-[#FAF8F4] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              aria-label="Send message"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-[#6B5F52] mt-2 px-1">
            Answers stay grounded in your saved archive. Enter to send · Shift+Enter for a new line.
          </p>
        </form>
      </div>
    </div>
  );
}
