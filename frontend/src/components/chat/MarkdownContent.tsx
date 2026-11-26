import React from 'react';

interface MarkdownContentProps {
  content: string;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = ({ content }) => {
  // Parse blocks: code blocks vs paragraphs/lists
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-800 break-words">
      {blocks.map((block, idx) => {
        if (!block) return null;

        // Code block
        if (block.startsWith('```') && block.endsWith('```')) {
          const lines = block.slice(3, -3).trim().split('\n');
          let lang = '';
          let code = '';
          if (lines[0] && !lines[0].includes(' ') && lines.length > 1) {
            lang = lines[0];
            code = lines.slice(1).join('\n');
          } else {
            code = lines.join('\n');
          }

          return (
            <div key={idx} className="my-2 overflow-hidden rounded-xl bg-slate-900 text-slate-100 shadow-xs">
              {lang && (
                <div className="flex items-center justify-between border-b border-slate-800 px-4 py-1.5 text-[11px] font-mono text-slate-400">
                  <span>{lang}</span>
                </div>
              )}
              <pre className="overflow-x-auto p-4 text-xs font-mono leading-relaxed">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        // Regular text block with paragraphs and list items
        const paragraphs = block.split(/\n\s*\n/);
        return (
          <React.Fragment key={idx}>
            {paragraphs.map((p, pIdx) => {
              const trimmed = p.trim();
              if (!trimmed) return null;

              // Unordered list
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                const items = trimmed.split(/\n[-*]\s+/).filter(Boolean);
                return (
                  <ul key={pIdx} className="list-disc space-y-1 pl-5">
                    {items.map((item, itemIdx) => (
                      <li key={itemIdx}>{renderInline(item)}</li>
                    ))}
                  </ul>
                );
              }

              // Headings
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={pIdx} className="text-sm font-bold text-slate-900 mt-2">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={pIdx} className="text-base font-bold text-slate-900 mt-2">
                    {renderInline(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith('# ')) {
                return (
                  <h2 key={pIdx} className="text-lg font-bold text-slate-900 mt-2">
                    {renderInline(trimmed.slice(2))}
                  </h2>
                );
              }

              return <p key={pIdx}>{renderInline(trimmed)}</p>;
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
};

// Simple inline parser for **bold** and `code`
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={index}
          className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono font-medium text-indigo-700 border border-slate-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}
