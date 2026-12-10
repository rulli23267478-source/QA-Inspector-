import React, { useRef } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import type { CodeLanguage } from '../types/qa';

interface CodeEditorPanelProps {
  title: string;
  filename: string;
  onFilenameChange?: (name: string) => void;
  language: CodeLanguage;
  onLanguageChange?: (lang: CodeLanguage) => void;
  value: string;
  onChange: (val: string) => void;
  highlightedLine?: number | null;
  onReset?: () => void;
  placeholder?: string;
  minHeightClass?: string;
}

export const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({
  title,
  filename,
  onFilenameChange,
  language,
  onLanguageChange,
  value,
  onChange,
  highlightedLine,
  onReset,
  placeholder,
  minHeightClass = 'h-[430px]',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = value.split('\n');
  const lineCount = Math.max(lines.length, 1);

  const handleScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result);
        if (onFilenameChange) onFilenameChange(file.name);
        if (onLanguageChange) {
          onLanguageChange(/\.tsx?$/.test(file.name) ? 'typescript' : 'javascript');
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-semibold text-slate-400 whitespace-nowrap shrink-0">
            {title}
          </span>
          <span className="text-slate-600" aria-hidden="true">
            /
          </span>
          {onFilenameChange ? (
            <input
              type="text"
              value={filename}
              onChange={(e) => onFilenameChange(e.target.value)}
              aria-label="Nombre del archivo"
              className="font-mono text-xs font-medium text-slate-100 bg-slate-950 border border-slate-700 rounded-md px-2.5 py-1 w-44 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
          ) : (
            <span className="font-mono text-xs font-medium text-slate-100 truncate">
              {filename}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onLanguageChange && (
            <div className="flex items-center bg-slate-950 border border-slate-800 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => onLanguageChange('typescript')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === 'typescript'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                TypeScript
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('javascript')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === 'javascript'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                JavaScript
              </button>
            </div>
          )}

          {onFilenameChange && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".ts,.tsx,.js,.jsx,.mjs"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-slate-400" />
                Cargar archivo
              </button>
            </>
          )}

          {onReset && (
            <button
              type="button"
              onClick={onReset}
              title="Restaurar ejemplo"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-slate-800/80 border border-slate-700 rounded-lg hover:bg-slate-800 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar
            </button>
          )}
        </div>
      </div>

      <div className={`relative flex bg-slate-950 ${minHeightClass}`}>
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 py-3.5 pr-2.5 pl-2 bg-slate-900/60 border-r border-slate-800 text-right select-none overflow-hidden font-mono text-xs leading-6 text-slate-500 tabular-nums shrink-0"
        >
          {Array.from({ length: lineCount }, (_, idx) => {
            const lineNum = idx + 1;
            const isHighlighted = highlightedLine === lineNum;
            return (
              <div
                key={lineNum}
                className={
                  isHighlighted
                    ? 'text-red-300 font-semibold bg-red-500/20 -mx-2 px-2 rounded-xs'
                    : ''
                }
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          spellCheck={false}
          placeholder={placeholder}
          aria-label={title}
          className="code-editor flex-1 w-full h-full p-3.5 font-mono text-xs leading-6 text-slate-100 bg-slate-950 placeholder:text-slate-600 resize-none focus:outline-none overflow-auto whitespace-pre"
        />
      </div>

      <div className="px-4 py-2 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs text-slate-400 tabular-nums">
        <span>
          {lineCount} {lineCount === 1 ? 'línea' : 'líneas'} · {value.length} caracteres
        </span>
        {highlightedLine ? (
          <span className="text-red-400 font-medium">
            Foco en línea {highlightedLine}
          </span>
        ) : (
          <span>Edición en vivo</span>
        )}
      </div>
    </div>
  );
};
