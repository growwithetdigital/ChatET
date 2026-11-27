import React, { useState } from 'react';
import { X, Code2, Eye, Copy, Check, Download } from 'lucide-react';
import { ArtifactItem } from '../types';

interface ArtifactPanelProps {
  artifact: ArtifactItem | null;
  onClose: () => void;
}

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({ artifact, onClose }) => {
  const [viewMode, setViewMode] = useState<'preview' | 'code'>(() => {
    if (!artifact) return 'code';
    const lang = artifact.language.toLowerCase();
    return lang === 'html' || lang === 'svg' ? 'preview' : 'code';
  });
  const [copied, setCopied] = useState(false);

  if (!artifact) return null;

  const langLower = artifact.language.toLowerCase();
  const isRenderable =
    langLower === 'html' ||
    langLower === 'svg' ||
    langLower === 'htm' ||
    artifact.code.trim().startsWith('<svg') ||
    artifact.code.trim().toLowerCase().startsWith('<!doctype html') ||
    artifact.code.trim().toLowerCase().startsWith('<html');

  const srcDoc =
    langLower === 'svg' || artifact.code.trim().startsWith('<svg')
      ? `<!DOCTYPE html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#040814;">${artifact.code}</body></html>`
      : artifact.code;

  const handleCopy = () => {
    navigator.clipboard.writeText(artifact.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const extMap: Record<string, string> = {
      html: 'html',
      svg: 'svg',
      javascript: 'js',
      js: 'js',
      typescript: 'ts',
      ts: 'ts',
      tsx: 'tsx',
      jsx: 'jsx',
      python: 'py',
      py: 'py',
      json: 'json',
      markdown: 'md',
      md: 'md',
      css: 'css',
    };
    const ext = extMap[langLower] || 'txt';
    const blob = new Blob([artifact.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chatet-artifact-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="w-full lg:w-[46%] xl:w-[44%] h-full border-l border-sky-500/20 bg-[#070e1d] flex flex-col z-20 shrink-0">
      {/* Header */}
      <div className="h-14 px-4 border-b border-sky-500/15 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">{artifact.title}</div>
          <div className="text-[11px] text-slate-400 font-mono truncate">
            {artifact.language || 'text'} · {artifact.code.split('\n').length} lines
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isRenderable && (
            <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                  viewMode === 'preview'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                  viewMode === 'code'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Code</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Copy artifact code"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Download artifact file"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Close artifact panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden bg-[#040814]">
        {isRenderable && viewMode === 'preview' ? (
          <iframe
            title={artifact.title}
            srcDoc={srcDoc}
            sandbox="allow-scripts"
            className="w-full h-full border-0 bg-white"
          />
        ) : (
          <pre className="w-full h-full overflow-auto p-4 text-xs font-mono text-sky-100 leading-relaxed whitespace-pre-wrap break-words">
            {artifact.code}
          </pre>
        )}
      </div>
    </aside>
  );
};
