import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  FileText,
  Home,
  Lightbulb,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import {
  auth,
  formatAuthError,
  reloadCurrentUser,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase.ts';
import {
  appendChatMessage,
  createMemory,
  deleteAllUserData,
  deleteConversation,
  deleteDocumentAndChunks,
  deleteMemory,
  ensureUserProfile,
  listConversations,
  listDocumentChunks,
  listDocuments,
  listMemories,
  listMessages,
  listSuggestions,
  saveExtractedDocument,
  saveSuggestions,
  setSuggestionStatus,
  touchMemoryAccessed,
  updateMemory,
  updateSuggestionDraft,
  updateUserProfile,
} from './lib/firestoreStore.ts';
import { askMemoryAssistant, type DocChunkPayload } from './lib/api.ts';
import type {
  ChatMessage,
  Citation,
  Conversation,
  DocumentRecord,
  ExtractedDocumentPayload,
  ExtractedSuggestionPayload,
  MemoryCard,
  MemoryCategory,
  MemorySuggestion,
  NavView,
  UserProfile,
} from './shared/types.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { MemoirBotanicalMark } from './components/BrandMark.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { LandingView } from './components/LandingView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { MemoriesView } from './components/MemoriesView.tsx';
import { DocumentsView } from './components/DocumentsView.tsx';
import { AssistantView } from './components/AssistantView.tsx';
import { SuggestionsView } from './components/SuggestionsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { MemoryModal } from './components/MemoryModal.tsx';
import { MemoryDetailDrawer } from './components/MemoryDetailDrawer.tsx';

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
  { id: 'memories', label: 'Memories', icon: BookOpen },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'suggestions', label: 'Extract & Suggest', icon: Lightbulb },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function MemoirWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<NavView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [memories, setMemories] = useState<MemoryCard[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [docChunksIndex, setDocChunksIndex] = useState<DocChunkPayload[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<MemorySuggestion[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [focusDocument, setFocusDocument] = useState<DocumentRecord | null>(null);
  const [pendingQuickPrompt, setPendingQuickPrompt] = useState<string | null>(null);
  const [inspectDocId, setInspectDocId] = useState<string | null>(null);

  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [editingMemory, setEditingMemory] = useState<MemoryCard | null>(null);
  const [selectedMemory, setSelectedMemory] = useState<MemoryCard | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  // Startup connection check & Auth state gate
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Global Cmd/Ctrl+K shortcut for quick search palette
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!user || !emailVerified) return;
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, emailVerified]);

  const loadAllChunksForDocuments = useCallback(
    async (uid: string, docs: DocumentRecord[]) => {
      const topDocs = docs.slice(0, 18);
      const all: DocChunkPayload[] = [];
      await Promise.all(
        topDocs.map(async (d) => {
          const chunks = await listDocumentChunks(uid, d.id);
          for (const c of chunks) {
            all.push({
              id: `${d.id}_${c.id}`,
              docId: d.id,
              docName: d.name,
              text: c.text,
            });
          }
        })
      );
      setDocChunksIndex(all.slice(0, 200));
    },
    []
  );

  // Load workspace data once authenticated and email-verified
  useEffect(() => {
    if (!authReady || !user || !emailVerified) {
      setProfile(null);
      setMemories([]);
      setDocuments([]);
      setDocChunksIndex([]);
      setConversations([]);
      setMessages([]);
      setSuggestions([]);
      setActiveConvId(null);
      return;
    }

    let cancelled = false;
    async function hydrate() {
      if (!user) return;
      setLoadingData(true);
      try {
        const [prof, mems, docs, convs, sugs] = await Promise.all([
          ensureUserProfile(user),
          listMemories(user.uid),
          listDocuments(user.uid),
          listConversations(user.uid),
          listSuggestions(user.uid),
        ]);
        if (cancelled) return;
        setProfile(prof);
        setMemories(mems);
        setDocuments(docs);
        setConversations(convs);
        setSuggestions(sugs);
        if (convs.length > 0) {
          setActiveConvId(convs[0].id);
          const firstMsgs = await listMessages(user.uid, convs[0].id);
          if (!cancelled) setMessages(firstMsgs);
        }
        void loadAllChunksForDocuments(user.uid, docs);
      } catch (err) {
        if (!cancelled) {
          showToast(
            err instanceof Error ? err.message : 'Unable to load your saved archive.',
            'error'
          );
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, emailVerified, loadAllChunksForDocuments, showToast]);

  async function handleSignIn(rememberMe = true) {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle(rememberMe);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleVerificationChecked(): Promise<boolean> {
    const refreshed = await reloadCurrentUser();
    if (refreshed && refreshed.emailVerified) {
      setUser(refreshed);
      setEmailVerified(true);
      return true;
    }
    return false;
  }

  async function handleSignOut() {
    await signOutUser();
    setView('dashboard');
  }

  function openNewMemoryModal() {
    setEditingMemory(null);
    setMemoryModalOpen(true);
  }

  async function handleSaveMemory(data: {
    title: string;
    description: string;
    category: MemoryCategory;
    tags: string[];
  }) {
    if (!user) return;
    if (editingMemory) {
      await updateMemory(user.uid, editingMemory.id, data);
      const updated: MemoryCard = {
        ...editingMemory,
        ...data,
        updatedAt: new Date(),
      };
      setMemories((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      if (selectedMemory?.id === updated.id) setSelectedMemory(updated);
      showToast('Memory updated.');
    } else {
      const created = await createMemory(user.uid, data);
      setMemories((prev) => [created, ...prev]);
      showToast('Memory saved.');
    }
  }

  async function handleSelectMemory(mem: MemoryCard) {
    setSelectedMemory(mem);
    if (!user) return;
    const touched = { ...mem, lastAccessedAt: new Date() };
    setMemories((prev) => prev.map((m) => (m.id === mem.id ? touched : m)));
    try {
      await touchMemoryAccessed(user.uid, mem.id);
    } catch {
      // Non-blocking access timestamp update
    }
  }

  async function handleDeleteMemory(mem: MemoryCard) {
    if (!user) return;
    await deleteMemory(user.uid, mem.id);
    setMemories((prev) => prev.filter((m) => m.id !== mem.id));
    if (selectedMemory?.id === mem.id) setSelectedMemory(null);
    showToast('Memory deleted.');
  }

  async function handleDocumentUploaded(extracted: ExtractedDocumentPayload) {
    if (!user) return;
    const { document, chunks } = await saveExtractedDocument(user.uid, extracted);
    setDocuments((prev) => [document, ...prev]);
    setDocChunksIndex((prev) => [
      ...chunks.map((c) => ({
        id: `${document.id}_${c.id}`,
        docId: document.id,
        docName: document.name,
        text: c.text,
      })),
      ...prev,
    ].slice(0, 200));
    showToast(`Saved "${document.name}" (${chunks.length} sections).`);
  }

  async function handleDeleteDocument(docRecord: DocumentRecord) {
    if (!user) return;
    await deleteDocumentAndChunks(user.uid, docRecord.id);
    setDocuments((prev) => prev.filter((d) => d.id !== docRecord.id));
    setDocChunksIndex((prev) => prev.filter((c) => c.docId !== docRecord.id));
    if (focusDocument?.id === docRecord.id) setFocusDocument(null);
    showToast(`Removed "${docRecord.name}".`);
  }

  async function handleSelectConversation(convId: string) {
    if (!user) return;
    setActiveConvId(convId);
    setChatError(null);
    try {
      const loaded = await listMessages(user.uid, convId);
      setMessages(loaded);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to load conversation.');
    }
  }

  function handleNewConversation() {
    setActiveConvId(null);
    setMessages([]);
    setChatError(null);
  }

  async function handleDeleteConversation(convId: string) {
    if (!user) return;
    await deleteConversation(user.uid, convId);
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    if (activeConvId === convId) {
      setActiveConvId(null);
      setMessages([]);
    }
    showToast('Conversation removed.');
  }

  async function handleSendMessage(question: string) {
    if (!user) return;
    setSendingChat(true);
    setChatError(null);
    const persistHistory = profile?.storeChatHistory ?? true;

    const convId =
      activeConvId ||
      `conv_${
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
          : Date.now().toString(36)
      }`;
    const isNewConv = !activeConvId;
    const convTitle = question.slice(0, 64) + (question.length > 64 ? '…' : '');

    const tempUserMsg: ChatMessage = {
      id: `local_u_${Date.now()}`,
      ownerId: user.uid,
      conversationId: convId,
      role: 'user',
      content: question,
      foundInKnowledge: true,
      citations: [],
      createdAt: new Date(),
    };
    const priorHistory = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const savedUserMsg = persistHistory
        ? await appendChatMessage(
            user.uid,
            convId,
            {
              role: 'user',
              content: question,
              foundInKnowledge: true,
              citations: [],
            },
            isNewConv ? convTitle : undefined
          )
        : tempUserMsg;

      if (persistHistory) {
        if (isNewConv) {
          setActiveConvId(convId);
          setConversations((prev) => [
            { id: convId, ownerId: user.uid, title: convTitle, createdAt: new Date(), updatedAt: new Date() },
            ...prev,
          ]);
        } else {
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, updatedAt: new Date() } : c))
          );
        }
        setMessages((prev) => prev.map((m) => (m.id === tempUserMsg.id ? savedUserMsg : m)));
      }

      const aiRes = await askMemoryAssistant({
        question,
        history: priorHistory,
        memories,
        chunks: docChunksIndex,
        focusDocumentId: focusDocument?.id,
      });

      const assistantMsg: ChatMessage = persistHistory
        ? await appendChatMessage(user.uid, convId, {
            role: 'assistant',
            content: aiRes.answer,
            foundInKnowledge: aiRes.foundInKnowledge,
            citations: aiRes.citations,
          })
        : {
            id: `local_a_${Date.now()}`,
            ownerId: user.uid,
            conversationId: convId,
            role: 'assistant',
            content: aiRes.answer,
            foundInKnowledge: aiRes.foundInKnowledge,
            citations: aiRes.citations,
            createdAt: new Date(),
          };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach the assistant right now.');
    } finally {
      setSendingChat(false);
    }
  }

  function handleOpenCitation(citation: Citation) {
    if (citation.type === 'memory') {
      const mem = memories.find((m) => m.id === citation.id);
      if (mem) {
        void handleSelectMemory(mem);
      } else {
        setView('memories');
      }
    } else {
      setInspectDocId(citation.id);
      setView('documents');
    }
  }

  async function handleSaveExtractedSuggestions(
    sourceNote: string,
    items: ExtractedSuggestionPayload[]
  ) {
    if (!user) return;
    const saved = await saveSuggestions(user.uid, sourceNote, items);
    setSuggestions((prev) => [...saved, ...prev]);
  }

  async function handleApproveSuggestion(sug: MemorySuggestion) {
    if (!user) return;
    const created = await createMemory(user.uid, {
      title: sug.title,
      description: sug.description,
      category: sug.category,
      tags: sug.tags,
    });
    await setSuggestionStatus(user.uid, sug.id, 'approved');
    setMemories((prev) => [created, ...prev]);
    setSuggestions((prev) =>
      prev.map((s) =>
        s.id === sug.id ? { ...s, status: 'approved', updatedAt: new Date() } : s
      )
    );
    showToast(`Saved "${sug.title}" to Memories.`);
  }

  async function handleDismissSuggestion(sug: MemorySuggestion) {
    if (!user) return;
    await setSuggestionStatus(user.uid, sug.id, 'dismissed');
    setSuggestions((prev) =>
      prev.map((s) =>
        s.id === sug.id ? { ...s, status: 'dismissed', updatedAt: new Date() } : s
      )
    );
    showToast('Suggestion dismissed.');
  }

  async function handleUpdateSuggestionDraft(
    suggestionId: string,
    updates: { title: string; description: string; category: MemoryCategory; tags: string[] }
  ) {
    if (!user) return;
    await updateSuggestionDraft(user.uid, suggestionId, updates);
    setSuggestions((prev) =>
      prev.map((s) => (s.id === suggestionId ? { ...s, ...updates, updatedAt: new Date() } : s))
    );
    showToast('Suggestion updated.');
  }

  async function handleSaveProfile(updates: {
    displayName: string;
    bio: string;
    aiSuggestionsEnabled: boolean;
    storeChatHistory: boolean;
  }) {
    if (!user) return;
    await updateUserProfile(user.uid, updates);
    setProfile((prev) => (prev ? { ...prev, ...updates, updatedAt: new Date() } : prev));
    showToast('Preferences updated.');
  }

  async function handleDeleteAllData() {
    if (!user) return;
    await deleteAllUserData(user.uid);
    setMemories([]);
    setDocuments([]);
    setDocChunksIndex([]);
    setConversations([]);
    setMessages([]);
    setSuggestions([]);
    setActiveConvId(null);
    setSelectedMemory(null);
    setFocusDocument(null);
    showToast('All saved information has been deleted.');
  }

  function navigateTo(nextView: NavView) {
    setView(nextView);
    setMobileMenuOpen(false);
  }

  const pendingSuggestionsCount = suggestions.filter((s) => s.status === 'pending').length;

  if (!authReady) {
    return (
      <div className="min-h-screen memoir-canvas-bg flex flex-col items-center justify-center gap-3">
        <MemoirBotanicalMark className="w-11 h-11" variant="forest" />
        <p className="font-display text-xl text-[#344C3B]">Loading Memoir AI…</p>
      </div>
    );
  }

  if (!user || !emailVerified) {
    return (
      <LandingView
        onSignIn={handleSignIn}
        signingIn={signingIn}
        error={authError}
        unverifiedEmail={user && !emailVerified ? user.email || 'your email address' : null}
        onVerificationChecked={handleVerificationChecked}
        onSignOutUnverified={handleSignOut}
      />
    );
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === view)?.label || 'Dashboard';

  return (
    <div className="min-h-screen memoir-canvas-bg text-[#333632] flex">
      {/* Desktop Deep Forest Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col memoir-sidebar-surface border-r border-[#26392C] sticky top-0 h-screen text-[#FAF8F4]">
        <div className="px-5 h-16 flex items-center border-b border-[#FAF8F4]/12">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="flex items-center gap-3 cursor-pointer group focus-visible:outline-[#D5A6A1]"
          >
            <MemoirBotanicalMark
              variant="ivory"
              className="w-8 h-8 transition-transform duration-200 group-hover:scale-[1.04]"
            />
            <div className="text-left leading-none">
              <span className="block font-display text-[19px] font-medium tracking-tight text-[#FAF8F4]">
                Memoir AI
              </span>
              <span className="block text-[10px] text-[#D5A6A1] mt-1 tracking-wide">
                Personal Journal
              </span>
            </div>
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-[#F1DFDA] ${
                  active
                    ? 'bg-[#FAF8F4] text-[#344C3B] shadow-[0_6px_16px_-8px_rgba(0,0,0,0.35)]'
                    : 'text-[#DCE5D9]/88 hover:text-[#FAF8F4] hover:bg-[#FAF8F4]/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      active ? 'text-[#344C3B]' : 'text-[#A9BD9F]'
                    }`}
                  />
                  {item.label}
                </span>
                {item.id === 'suggestions' && pendingSuggestionsCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      active ? 'text-[#854B45]' : 'text-[#F1DFDA]'
                    }`}
                  >
                    {pendingSuggestionsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-[#FAF8F4]/12">
          <button
            type="button"
            onClick={() => navigateTo('settings')}
            className="w-full flex items-center gap-3 text-left p-2.5 rounded-xl hover:bg-[#FAF8F4]/10 transition-colors cursor-pointer focus-visible:outline-[#F1DFDA]"
          >
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#D5A6A1]/60 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#F1DFDA] text-[#344C3B] text-xs font-semibold flex items-center justify-center shrink-0">
                {(profile?.displayName || user.displayName || 'M').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#FAF8F4] truncate">
                {profile?.displayName || user.displayName || 'Account'}
              </p>
              <p className="text-xs text-[#DCE5D9]/72 truncate">
                {profile?.email || user.email}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-[#26392C]/45 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-68 max-w-[82vw] h-full memoir-sidebar-surface border-r border-[#26392C] flex flex-col animate-memoir-drawer-in text-[#FAF8F4]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 h-16 flex items-center justify-between border-b border-[#FAF8F4]/12">
              <div className="flex items-center gap-2.5">
                <MemoirBotanicalMark variant="ivory" className="w-8 h-8" />
                <span className="font-display text-lg font-medium text-[#FAF8F4]">Memoir AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#DCE5D9] hover:text-[#FAF8F4] rounded-lg cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1.5" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FAF8F4] text-[#344C3B]'
                        : 'text-[#DCE5D9]/88 hover:bg-[#FAF8F4]/10'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#344C3B]' : 'text-[#A9BD9F]'}`} />
                      {item.label}
                    </span>
                    {item.id === 'suggestions' && pendingSuggestionsCount > 0 && (
                      <span
                        className={`font-mono tabular-nums text-xs font-semibold ${
                          active ? 'text-[#854B45]' : 'text-[#F1DFDA]'
                        }`}
                      >
                        {pendingSuggestionsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#FAF8F4]/12">
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="w-full flex items-center gap-3 text-left p-2 rounded-xl hover:bg-[#FAF8F4]/10 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[#F1DFDA] text-[#344C3B] text-xs font-semibold flex items-center justify-center shrink-0">
                  {(profile?.displayName || user.displayName || 'M').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#FAF8F4] truncate">
                    {profile?.displayName || user.displayName || 'Account'}
                  </p>
                  <p className="text-xs text-[#DCE5D9]/72 truncate">
                    {profile?.email || user.email}
                  </p>
                </div>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Soft Cream Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 bg-[#F3EEE7]/88 backdrop-blur-md border-b border-[#A99B8C]/28 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#344C3B] hover:bg-[#E8E0D5] rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#6B5F52] hidden sm:inline">Memoir AI</span>
              <span className="text-[#A99B8C] hidden sm:inline">/</span>
              <span className="font-display text-base font-medium text-[#344C3B] truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm text-[#57524C] hover:text-[#344C3B] bg-[#FAF8F4] hover:bg-white border border-[#A99B8C]/38 hover:border-[#879B83] rounded-xl transition-colors cursor-pointer"
              aria-label="Quick search"
            >
              <Search className="w-4 h-4 text-[#4E634B]" />
              <span className="hidden md:inline">Search archive…</span>
              <kbd className="hidden sm:inline font-mono text-[10px] text-[#6B5F52] bg-[#F3EEE7] border border-[#A99B8C]/35 rounded px-1.5 py-0.5 leading-none">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={openNewMemoryModal}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-sm font-medium text-[#FAF8F4] bg-[#344C3B] hover:bg-[#26392C] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_4px_12px_-4px_rgba(52,76,59,0.45)]"
            >
              <Plus className="w-4 h-4 text-[#F1DFDA]" />
              <span className="hidden sm:inline">New memory</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-8 max-w-6xl w-full mx-auto">
          <div key={view} className="animate-memoir-view-enter">
          {view === 'dashboard' && (
            <DashboardView
              profile={profile}
              memories={memories}
              documents={documents}
              suggestions={suggestions}
              loading={loadingData}
              onNavigate={navigateTo}
              onNewMemory={openNewMemoryModal}
              onSelectMemory={(m) => void handleSelectMemory(m)}
              onQuickAsk={(q) => {
                setFocusDocument(null);
                setPendingQuickPrompt(q);
                setView('assistant');
              }}
            />
          )}

          {view === 'assistant' && (
            <AssistantView
              conversations={conversations}
              activeConversationId={activeConvId}
              messages={messages}
              memories={memories}
              documents={documents}
              sending={sendingChat}
              error={chatError}
              focusDocument={focusDocument}
              pendingQuickPrompt={pendingQuickPrompt}
              storeChatHistory={profile?.storeChatHistory ?? true}
              onClearQuickPrompt={() => setPendingQuickPrompt(null)}
              onClearFocusDocument={() => setFocusDocument(null)}
              onSelectConversation={(id) => void handleSelectConversation(id)}
              onNewConversation={handleNewConversation}
              onDeleteConversation={(id) => void handleDeleteConversation(id)}
              onSendMessage={handleSendMessage}
              onOpenCitation={handleOpenCitation}
            />
          )}

          {view === 'memories' && (
            <MemoriesView
              memories={memories}
              chunks={docChunksIndex}
              loading={loadingData}
              onNewMemory={openNewMemoryModal}
              onSelectMemory={(m) => void handleSelectMemory(m)}
              onEditMemory={(m) => {
                setEditingMemory(m);
                setMemoryModalOpen(true);
              }}
              onDeleteMemory={(m) => void handleDeleteMemory(m)}
              onOpenDocument={(docId) => {
                setInspectDocId(docId);
                setView('documents');
              }}
            />
          )}

          {view === 'documents' && (
            <DocumentsView
              documents={documents}
              loading={loadingData}
              onDocumentUploaded={handleDocumentUploaded}
              onDeleteDocument={handleDeleteDocument}
              onAskDocument={(doc) => {
                setFocusDocument(doc);
                handleNewConversation();
                setView('assistant');
              }}
              onLoadChunks={(docId) => listDocumentChunks(user.uid, docId)}
              initialInspectDocId={inspectDocId}
              onClearInspectDocId={() => setInspectDocId(null)}
            />
          )}

          {view === 'suggestions' && (
            <SuggestionsView
              suggestions={suggestions}
              aiSuggestionsEnabled={profile?.aiSuggestionsEnabled ?? true}
              loading={loadingData}
              onSaveExtracted={handleSaveExtractedSuggestions}
              onApprove={handleApproveSuggestion}
              onDismiss={handleDismissSuggestion}
              onUpdateDraft={handleUpdateSuggestionDraft}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              profile={profile}
              memories={memories}
              documents={documents}
              suggestions={suggestions}
              onSaveProfile={handleSaveProfile}
              onDeleteAllData={handleDeleteAllData}
              onSignOut={handleSignOut}
            />
          )}
          </div>
        </main>
      </div>

      {/* Modals & Drawers */}
      <CommandPalette
        open={commandPaletteOpen}
        memories={memories}
        documents={documents}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={navigateTo}
        onNewMemory={openNewMemoryModal}
        onSelectMemory={(m) => void handleSelectMemory(m)}
        onInspectDocument={(docId) => {
          setInspectDocId(docId);
          setView('documents');
        }}
        onQuickAsk={(q) => {
          setFocusDocument(null);
          setPendingQuickPrompt(q);
          setView('assistant');
        }}
      />

      <MemoryModal
        open={memoryModalOpen}
        initial={editingMemory}
        onClose={() => setMemoryModalOpen(false)}
        onSave={handleSaveMemory}
      />

      <MemoryDetailDrawer
        memory={selectedMemory}
        onClose={() => setSelectedMemory(null)}
        onEdit={(mem) => {
          setSelectedMemory(null);
          setEditingMemory(mem);
          setMemoryModalOpen(true);
        }}
        onDelete={(mem) => void handleDeleteMemory(mem)}
        onAskAbout={(mem) => {
          setSelectedMemory(null);
          setFocusDocument(null);
          setPendingQuickPrompt(`Tell me everything saved about "${mem.title}" and related notes.`);
          setView('assistant');
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-sm font-medium shadow-lg border transition-all animate-memoir-modal-in ${
            toast.tone === 'error'
              ? 'bg-[#F1DFDA] border-[#D5A6A1] text-[#6E3B36]'
              : 'bg-[#344C3B] border-[#26392C] text-[#FAF8F4]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MemoirWorkspace />
    </ErrorBoundary>
  );
}
