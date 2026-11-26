import React from 'react';
import { useAuth } from '../context/AuthContext';
import { User, LogOut, Shield, Calendar, Database, Cpu, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Profile: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">User Profile & System Settings</h2>
        <p className="mt-1 text-sm text-slate-500">
          Account details and connected retrieval pipeline status.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-xl font-bold text-white shadow-md shadow-indigo-100">
            {user?.username.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{user?.username}</h3>
            <div className="mt-1 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3 w-3" /> Active Session
              </span>
              {user?.is_staff && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700 border border-purple-200">
                  <Shield className="h-3 w-3" /> Admin Staff
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-6">
          <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <User className="h-4 w-4 text-indigo-500" />
              <span>Username</span>
            </div>
            <p className="mt-1 text-sm font-bold text-slate-800">{user?.username}</p>
          </div>

          <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Calendar className="h-4 w-4 text-indigo-500" />
              <span>Member Since</span>
            </div>
            <p className="mt-1 text-sm font-bold text-slate-800">
              {user?.date_joined ? new Date(user.date_joined).toLocaleDateString() : 'Active User'}
            </p>
          </div>
        </div>

        {/* System & Architecture Info */}
        <div className="border-t border-slate-100 pt-6">
          <h4 className="text-sm font-bold text-slate-800 mb-3">Pipeline Architecture</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Cpu className="h-4 w-4 text-indigo-600" />
                <span>LLM Gateway</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">Groq API (Llama 3.3 70B Versatile) + Ollama Fallback</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Database className="h-4 w-4 text-indigo-600" />
                <span>Vector Database</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">Persistent ChromaDB Cosine Index</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Shield className="h-4 w-4 text-indigo-600" />
                <span>Security</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">Session Cookie + CSRF Protection</p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-6 flex justify-end">
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition shadow-sm"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
