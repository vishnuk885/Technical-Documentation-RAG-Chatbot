import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { chatApi } from '../api/chatApi';
import { documentApi } from '../api/documentApi';
import type { ChatMessage, ConversationItem, DocumentItem } from '../types';
import { MarkdownContent } from '../components/chat/MarkdownContent';
import {
  Send,
  Sparkles,
  Bot,
  User,
  Plus,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Cpu,
  Trash2,
  AlertCircle,
  FileText,
  Copy,
  Check,
} from 'lucide-react';

export const Chat: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<number | undefined>(
    searchParams.get('id') ? Number(searchParams.get('id')) : undefined
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputQuery, setInputQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [expandedCitationIndex, setExpandedCitationIndex] = useState<number | null>(null);
  const [citationVisibility, setCitationVisibility] = useState<Record<number, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [contextMode, setContextMode] = useState<'none' | 'single' | 'multiple' | 'all'>('none');
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<number[]>([]);
  const [providerMode, setProviderMode] = useState<'automatic' | 'manual'>('automatic');
  const [provider, setProvider] = useState<'groq' | 'ollama'>('groq');
  const [model, setModel] = useState('');
  const [providerStatus, setProviderStatus] = useState<any>(null);
  const [copiedMessageIndex, setCopiedMessageIndex] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Load conversations list
  const loadConversations = async () => {
    try {
      const list = await chatApi.listConversations();
      setConversations(list);
    } catch {
      // Ignored if offline
    }
  };

  useEffect(() => {
    const documentId = Number(searchParams.get('documentId'));
    if (documentId > 0) {
      setContextMode(searchParams.get('context') === 'single' ? 'single' : 'multiple');
      setSelectedDocumentIds((previous) =>
        previous.includes(documentId) ? previous : [documentId]
      );
    }
    loadConversations();
    documentApi.list().then((docs) => setDocuments(docs.filter((doc) => doc.status === 'ready'))).catch(() => {});
    chatApi.providerStatus().then((status) => {
      setProviderStatus(status);
      if (status?.providers) {
        if (!status.providers.groq?.available && status.providers.ollama?.available) {
          setProvider('ollama');
        } else if (status.providers.groq?.available) {
          setProvider('groq');
        }
      }
    }).catch(() => {});
  }, [searchParams]);

  // Load specific conversation if id is set
  useEffect(() => {
    const loadConversationDetail = async () => {
      if (!currentConversationId) {
        setMessages([]);
        return;
      }
      try {
        setLoading(true);
        const data = await chatApi.getConversation(currentConversationId);
        setMessages(data.messages || []);
        setContextMode(data.document_context_mode || 'none');
        setSelectedDocumentIds(data.document_ids || []);
      } catch {
        setError('Failed to load past conversation messages.');
      } finally {
        setLoading(false);
      }
    };
    loadConversationDetail();
  }, [currentConversationId]);

  const handleNewChat = () => {
    setCurrentConversationId(undefined);
    setSearchParams({});
    setMessages([]);
    setCitationVisibility({});
    setInputQuery('');
    setError(null);
    textareaRef.current?.focus();
  };

  const handleSelectConversation = (id: number) => {
    setCurrentConversationId(id);
    setCitationVisibility({});
    setSearchParams({ id: String(id) });
    setError(null);
  };

  const handleDeleteConversation = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await chatApi.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (currentConversationId === id) {
        handleNewChat();
      }
    } catch {
      alert('Failed to delete conversation.');
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = inputQuery.trim();
    if (!query || loading) return;

    setError(null);
    setInputQuery('');

    // Append user message immediately
    const userMsg: ChatMessage = {
      role: 'user',
      content: query,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    setSlowRequest(false);
    const slowRequestTimer = window.setTimeout(() => setSlowRequest(true), 12000);

    try {
      const response = await chatApi.ask(query, currentConversationId, {
        context_mode: contextMode,
        document_ids: selectedDocumentIds,
        provider_mode: providerMode,
        provider: providerMode === 'manual' ? provider : undefined,
        model: model || undefined,
      });

      if (response.success && response.answer) {
        const assistantMsg: ChatMessage = {
          role: 'assistant',
          content: response.answer,
          citations: response.citations,
          provider: response.provider,
          model: response.model,
          created_at: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (response.conversation_id && !currentConversationId) {
          setCurrentConversationId(response.conversation_id);
          setSearchParams({ id: String(response.conversation_id) });
          loadConversations();
        }
      } else {
        throw new Error(response.error || 'Failed to generate answer.');
      }
    } catch (err: any) {
      setError(err.message || 'Error communicating with RAG chat pipeline.');
      const errorMsg: ChatMessage = {
        role: 'assistant',
        content: `**Error:** ${err.message || 'Unable to complete request. Please verify the backend and LLM provider configuration.'}`,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      window.clearTimeout(slowRequestTimer);
      setSlowRequest(false);
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleCopyAnswer = async (messageIndex: number, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedMessageIndex(messageIndex);
    window.setTimeout(() => setCopiedMessageIndex(null), 1600);
  };

  return (
    <div className="flex h-[calc(100vh-7rem)] w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Left Chat History Pane */}
      <div className="hidden md:flex w-72 flex-col border-r border-slate-200 bg-slate-50/70">
        <div className="p-3 border-b border-slate-200">
          <button
            onClick={handleNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
          >
            <Plus className="h-4 w-4" />
            New Conversation
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Recent Sessions
          </div>
          {conversations.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-400">
              No previous chats found
            </p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                onClick={() => handleSelectConversation(c.id)}
                className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-medium cursor-pointer transition ${
                  currentConversationId === c.id
                    ? 'bg-indigo-100/80 text-indigo-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="truncate pr-2">
                  <p className="truncate">{c.title}</p>
                  <p className="text-[10px] text-slate-400">
                    {new Date(c.created_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={(e) => handleDeleteConversation(c.id, e)}
                  title="Delete conversation"
                  className="hidden group-hover:block text-slate-400 hover:text-rose-600 p-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col overflow-hidden bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5">
          <select
            value={contextMode}
            onChange={(event) => setContextMode(event.target.value as typeof contextMode)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            aria-label="Document context"
          >
            <option value="none">No document context</option>
            <option value="single">Single document</option>
            <option value="multiple">Multiple documents</option>
            <option value="all">All my documents</option>
          </select>
          {contextMode === 'single' || contextMode === 'multiple' ? (
            <select
              multiple={contextMode === 'multiple'}
              value={contextMode === 'single' ? String(selectedDocumentIds[0] || '') : selectedDocumentIds.map(String)}
              onChange={(event) => {
                if (contextMode === 'single') {
                  setSelectedDocumentIds(event.target.value ? [Number(event.target.value)] : []);
                } else {
                  setSelectedDocumentIds(Array.from(event.target.selectedOptions, (option) => Number(option.value)));
                }
              }}
              className="max-w-56 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              aria-label="Selected documents"
            >
              {contextMode === 'single' && <option value="">Select document</option>}
              {documents.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title} · {document.total_pages || 0} pages
                </option>
              ))}
            </select>
          ) : null}
          <select
            value={providerMode}
            onChange={(event) => setProviderMode(event.target.value as typeof providerMode)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            aria-label="AI mode"
          >
            <option value="automatic">Automatic AI</option>
            <option value="manual">Manual provider</option>
          </select>
          {providerMode === 'manual' && (
            <>
              <select
                value={
                  providerStatus?.providers?.[provider]?.available
                    ? provider
                    : providerStatus?.providers?.groq?.available
                      ? 'groq'
                      : providerStatus?.providers?.ollama?.available
                        ? 'ollama'
                        : ''
                }
                onChange={(event) => {
                  setProvider(event.target.value as typeof provider);
                  setModel('');
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                aria-label="AI provider"
                disabled={Boolean(providerStatus) && !providerStatus?.providers?.groq?.available && !providerStatus?.providers?.ollama?.available}
              >
                {providerStatus && !providerStatus?.providers?.groq?.available && !providerStatus?.providers?.ollama?.available && (
                  <option value="">No provider configured</option>
                )}
                {providerStatus?.providers?.groq?.available && <option value="groq">Groq</option>}
                {providerStatus?.providers?.ollama?.available && <option value="ollama">Ollama</option>}
              </select>
              {providerStatus?.providers?.[provider]?.models?.length > 0 && (
                <select
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                  aria-label="AI model"
                >
                  <option value="">Default model</option>
                  {providerStatus.providers[provider].models.map((item: { name: string }) => (
                    <option key={item.name} value={item.name}>{item.name}</option>
                  ))}
                </select>
              )}
              {providerStatus && !providerStatus?.providers?.groq?.available && !providerStatus?.providers?.ollama?.available && (
                <p className="max-w-64 text-xs text-amber-700" role="status">
                  Add GROQ_API_KEY in Render backend Environment to enable answers, or configure a reachable Ollama server.
                </p>
              )}
            </>
          )}
          {providerMode === 'automatic' && providerStatus && !providerStatus?.providers?.groq?.available && !providerStatus?.providers?.ollama?.available && (
            <p className="max-w-64 text-xs text-amber-700" role="status">
              No AI provider is available. Add GROQ_API_KEY in Render backend Environment to enable answers.
            </p>
          )}
        </div>
        {/* Chat Messages Scrollable Window */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center p-6 max-w-lg mx-auto">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 mb-4 shadow-xs">
                <Sparkles className="h-7 w-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">
                Ask DocuMind Assistant
              </h3>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                Ask about your uploaded documents in your own words. I’ll give a clear answer and show the source passages I used. You can ask follow-up questions anytime.
              </p>

              <div className="mt-6 grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-2">
                {[
                  'What are the main endpoints in the documentation?',
                  'How does authentication and CSRF work?',
                  'Summarize the system requirements',
                  'What error codes are documented?',
                ].map((suggested, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setInputQuery(suggested);
                      textareaRef.current?.focus();
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/30 transition text-left"
                  >
                    "{suggested}"
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div
                key={index}
                className={`flex gap-3 sm:gap-4 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-2xl rounded-2xl p-4 sm:p-5 ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-50 border border-slate-200 shadow-xs'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <div>
                      {/* Provider Header Badge */}
                      {msg.provider && (
                        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                          <Cpu className="h-3 w-3 text-indigo-500" />
                          <span>
                            {msg.provider.toLowerCase() === 'ollama'
                              ? `Ollama${msg.model ? ` · ${msg.model}` : ' (local)'}`
                              : msg.provider.toLowerCase() === 'groq'
                                ? `Groq${msg.model ? ` · ${msg.model}` : ' (cloud)'}`
                                : `Answer source: ${msg.provider}`}
                          </span>
                        </div>
                      )}

                      {/* Main Message Content */}
                      <MarkdownContent content={msg.content} />
                      <button
                        type="button"
                        onClick={() => handleCopyAnswer(index, msg.content)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-indigo-200 hover:text-indigo-700"
                        aria-label="Copy answer"
                      >
                        {copiedMessageIndex === index ? (
                          <><Check className="h-3.5 w-3.5" /> Copied</>
                        ) : (
                          <><Copy className="h-3.5 w-3.5" /> Copy answer</>
                        )}
                      </button>

                      {/* Citations Panel */}
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-slate-200/80">
                          <button
                            type="button"
                            aria-expanded={citationVisibility[index] !== false}
                            onClick={() =>
                              setCitationVisibility((previous) => ({
                                ...previous,
                                [index]: previous[index] === false,
                              }))
                            }
                            className="mb-2 flex w-full items-center gap-1.5 text-left text-xs font-bold text-slate-700"
                          >
                            <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                            <span>Source Citations ({msg.citations.length})</span>
                            {citationVisibility[index] === false ? (
                              <ChevronDown className="ml-auto h-3.5 w-3.5 text-slate-400" />
                            ) : (
                              <ChevronUp className="ml-auto h-3.5 w-3.5 text-slate-400" />
                            )}
                          </button>

                          {citationVisibility[index] !== false && (
                            <>
                              <p className="mb-2 text-[11px] text-slate-500">
                                Retrieved passages used as context; they may not contain the exact term asked about.
                              </p>
                              <div className="space-y-2">
                                {msg.citations.map((cite, cIdx) => (
                                  <div
                                    key={cIdx}
                                    className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xs"
                                  >
                                    <div
                                      className="flex items-center justify-between font-semibold text-slate-800 cursor-pointer"
                                      onClick={() =>
                                        setExpandedCitationIndex(
                                          expandedCitationIndex === cIdx ? null : cIdx
                                        )
                                      }
                                    >
                                      <div className="flex items-center gap-2 truncate">
                                        <FileText className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                                        <span className="truncate">{cite.document}</span>
                                        {cite.page && (
                                          <span className="rounded bg-indigo-50 px-1.5 py-0.2 text-[10px] font-medium text-indigo-700">
                                            Page {cite.page}
                                          </span>
                                        )}
                                      </div>
                                      <button type="button" className="text-slate-400 hover:text-slate-600">
                                        {expandedCitationIndex === cIdx ? (
                                          <ChevronUp className="h-3.5 w-3.5" />
                                        ) : (
                                          <ChevronDown className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    </div>

                                    {expandedCitationIndex === cIdx && (
                                      <div className="mt-2 rounded-lg bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-600 border border-slate-100">
                                        "{cite.snippet}"
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {msg.role === 'user' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700 shadow-xs">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}

          {/* Loading indicator */}
          {loading && (
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600">
                <div className="h-2 w-2 animate-bounce rounded-full bg-indigo-600 [animation-delay:-0.3s]" />
                <div className="h-2 w-2 animate-bounce rounded-full bg-indigo-600 [animation-delay:-0.15s]" />
                <div className="h-2 w-2 animate-bounce rounded-full bg-indigo-600" />
                <span className="ml-1 text-slate-500 font-medium" role="status" aria-live="polite">
                  {slowRequest
                    ? 'Still working on your answer. Larger documents or a busy AI provider can take a little longer—no need to resend your question.'
                    : 'Looking through your documents and preparing a clear, source-backed answer...'}
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar Form */}
        <div className="border-t border-slate-200 bg-white p-3 sm:p-4">
          {error && (
            <div className="mb-2 flex items-center gap-1.5 text-xs text-rose-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <form onSubmit={handleSendMessage} className="flex items-end gap-2">
            <div className="relative flex-1">
              <textarea
                ref={textareaRef}
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask questions about your uploaded technical documentation..."
                rows={1}
                disabled={loading}
                className="w-full resize-none rounded-xl border border-slate-300 bg-slate-50/50 py-3 pl-4 pr-12 text-sm text-slate-900 outline-none transition focus:border-indigo-600 focus:bg-white focus:ring-2 focus:ring-indigo-100 max-h-32"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !inputQuery.trim()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          <p className="mt-1.5 text-center text-[11px] text-slate-400">
            Press Enter to submit, Shift+Enter for new line. Grounded exclusively on uploaded documentation.
          </p>
        </div>
      </div>
    </div>
  );
};
