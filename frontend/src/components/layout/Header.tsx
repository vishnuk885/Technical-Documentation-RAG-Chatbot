import React from 'react';
import { Menu, Plus, MessageSquare, Moon, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';

interface HeaderProps {
  onToggleSidebar: () => void;
  title?: string;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  title,
  theme = 'light',
  onToggleTheme,
}) => {
  return (
    <header className="workspace-header">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-bold text-slate-800">{title || 'DocuMind AI'}</h1>
      </div>

      <div className="workspace-header-actions">
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="header-icon-button"
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          </button>
        )}
        <Link
          to="/upload"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Upload Doc</span>
        </Link>
        <Link
          to="/chat"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
        >
          <MessageSquare className="h-4 w-4" />
          <span className="hidden sm:inline">New Query</span>
        </Link>
      </div>
    </header>
  );
};
