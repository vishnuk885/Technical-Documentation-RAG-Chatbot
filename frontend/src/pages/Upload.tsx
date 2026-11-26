import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { documentApi } from '../api/documentApi';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  Database,
  Cpu,
} from 'lucide-react';

export const Upload: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState<boolean>(false);
  const [indexingStage, setIndexingStage] = useState<string>('');
  const [successDocId, setSuccessDocId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (file: File) => {
    setError(null);
    setSuccessDocId(null);
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF documents are supported for technical ingestion.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('File size exceeds the 20MB limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setError(null);
    setUploading(true);
    setUploadProgress(0);
    setIndexingStage('Uploading PDF to backend...');

    try {
      const res = await documentApi.upload(selectedFile, (percent) => {
        setUploadProgress(percent);
        if (percent === 100) {
          setIndexingStage('Extracting text & computing embeddings with ChromaDB...');
        }
      });

      if (res.success) {
        setUploadProgress(100);
        setSuccessDocId(res.document_id);
        setIndexingStage('Indexed successfully and ready for Q&A!');
      } else {
        throw new Error(res.error || 'Indexing pipeline reported an error.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload and indexing failed. Check server logs.');
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setSelectedFile(null);
    setUploadProgress(0);
    setUploading(false);
    setSuccessDocId(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Upload Technical Documentation</h2>
        <p className="mt-1 text-sm text-slate-500">
          Upload API manuals, user guides, or design specifications. The backend automatically extracts pages with PyMuPDF, chunks the text, creates Sentence-Transformer embeddings, and stores them in ChromaDB.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-4 text-sm text-rose-700 border border-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successDocId ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-200">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">Document Ingested & Ready!</h3>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            {selectedFile?.name} has been processed, chunked, and embedded into the vector store.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={resetForm}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Upload Another PDF
            </button>
            <Link
              to="/documents"
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              View in Documents Library
            </Link>
            <Link
              to="/chat"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 shadow-sm"
            >
              Ask AI about this Doc <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Drag & Drop Area */}
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-all ${
              dragActive
                ? 'border-indigo-600 bg-indigo-50/50 scale-[1.01]'
                : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 mb-3 shadow-inner">
              <UploadCloud className="h-7 w-7" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              Drag & drop your PDF file here, or <span className="text-indigo-600 underline">browse</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">PDF documents up to 20MB</p>
          </div>

          {/* Selected File Details */}
          {selectedFile && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600 shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="truncate">
                    <p className="truncate text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                    <p className="text-xs text-slate-400">
                      {(selectedFile.size / 1024 / 1024).toFixed(2)} MB • PDF
                    </p>
                  </div>
                </div>
                {!uploading && (
                  <button
                    onClick={resetForm}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Progress and status */}
              {uploading && (
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium">{indexingStage}</span>
                    <span className="font-bold">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-300 ease-out"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Upload trigger button */}
              {!uploading && (
                <div className="mt-4 flex justify-end">
                  <button
                    onClick={handleUpload}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
                  >
                    <UploadCloud className="h-4 w-4" />
                    Start Processing & Indexing
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Pipeline Features Explainer */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <FileText className="h-4 w-4 text-indigo-600" />
                <span>PyMuPDF Extraction</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Extracts clean text page-by-page preserving structure and page numbers for source citations.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Cpu className="h-4 w-4 text-indigo-600" />
                <span>Smart Chunking</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Chunks paragraphs with configurable overlap to preserve technical context across boundaries.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Database className="h-4 w-4 text-indigo-600" />
                <span>Vector Ingestion</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Generates normalized dense embeddings stored permanently in local ChromaDB collections.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
