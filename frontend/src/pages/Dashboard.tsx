import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { documentApi } from '../api/documentApi';
import { chatApi } from '../api/chatApi';
import type { DocumentItem, ConversationItem } from '../types';
import {
  FileText,
  UploadCloud,
  MessageSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  Database,
  Layers,
} from 'lucide-react';

export const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [docs, convs] = await Promise.allSettled([
          documentApi.list(),
          chatApi.listConversations(),
        ]);
        if (docs.status === 'fulfilled') setDocuments(docs.value);
        if (convs.status === 'fulfilled') setConversations(convs.value);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const readyDocs = documents.filter((d) => d.status === 'ready');
  const totalChunks = documents.reduce((acc, d) => acc + (d.total_chunks || 0), 0);
  const totalPages = documents.reduce((acc, d) => acc + (d.total_pages || 0), 0);

  return (
    <div className="workspace-page dashboard-page">
      <div className="dashboard-intro surface-panel">
        <div>
          <span className="dashboard-eyebrow">Knowledge workspace</span>
          <h2>Welcome back, {user?.username}</h2>
          <p>Review your document library, continue recent conversations, or ask a new source-backed question.</p>
        </div>
        <div className="dashboard-actions">
            <Link
              to="/upload"
              className="primary-action"
            >
              <UploadCloud className="h-4 w-4" />
              Upload PDF
            </Link>
            <Link
              to="/chat"
              className="secondary-action"
            >
              <MessageSquare className="h-4 w-4" />
              Ask Question
            </Link>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="metric-grid">
        <div className="metric-item surface-panel">
          <div className="metric-label"><span>Documents</span><FileText size={16} /></div>
          <strong>{documents.length}</strong>
          <small>{readyDocs.length} ready for retrieval</small>
        </div>

        <div className="metric-item surface-panel">
          <div className="metric-label"><span>Indexed chunks</span><Database size={16} /></div>
          <strong>{totalChunks}</strong>
          <small>Stored in ChromaDB</small>
        </div>

        <div className="metric-item surface-panel">
          <div className="metric-label"><span>Pages</span><Layers size={16} /></div>
          <strong>{totalPages}</strong>
          <small>Extracted from PDFs</small>
        </div>

        <div className="metric-item surface-panel">
          <div className="metric-label"><span>Conversations</span><MessageSquare size={16} /></div>
          <strong>{conversations.length}</strong>
          <small>Saved sessions</small>
        </div>
      </div>

      {/* Main Content Grid: Recent Documents & Recent Chats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Recent Documents */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">Recent Documentation</h3>
            <Link to="/documents" className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            </div>
          ) : documents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
              <UploadCloud className="mx-auto h-8 w-8 text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-slate-700">No documents uploaded yet</p>
              <p className="text-xs text-slate-500 mt-1">Upload PDF technical manuals or API documentation to get started.</p>
              <Link
                to="/upload"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Upload First PDF
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden">
              {documents.slice(0, 5).map((doc) => (
                <div key={doc.id} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3 overflow-hidden pr-3">
                    <div className="rounded-lg bg-slate-100 p-2 text-slate-600 shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="truncate">
                      <p className="truncate text-sm font-semibold text-slate-800">{doc.title}</p>
                      <p className="text-xs text-slate-400">
                        {doc.total_pages || 0} pages • {doc.total_chunks || 0} chunks • {new Date(doc.uploaded_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div>
                    {doc.status === 'ready' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" /> Ready
                      </span>
                    )}
                    {doc.status === 'processing' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
                        <Clock className="h-3 w-3 animate-spin" /> Indexing
                      </span>
                    )}
                    {doc.status === 'error' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 border border-rose-200">
                        <AlertTriangle className="h-3 w-3" /> Error
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Recent Conversations */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">Recent Chats</h3>
            <Link to="/chat" className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800">
              New <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
              <MessageSquare className="mx-auto h-7 w-7 text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-slate-700">No chat history yet</p>
              <p className="text-xs text-slate-500 mt-1">Ask questions about your uploaded documents.</p>
              <Link
                to="/chat"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                Start Chat
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {conversations.slice(0, 5).map((conv) => (
                <Link
                  key={conv.id}
                  to={`/chat?id=${conv.id}`}
                  className="block rounded-lg p-3 hover:bg-slate-50 transition border border-slate-100"
                >
                  <p className="truncate text-xs font-semibold text-slate-800">{conv.title}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {conv.message_count || 0} messages • {new Date(conv.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
