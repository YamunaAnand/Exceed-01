import { RotateCcw } from 'lucide-react';
import type { KeyboardEvent } from 'react';

interface JavaCodeEditorProps {
  value: string;
  onChange: (nextCode: string) => void;
  onReset: () => void;
  disabled?: boolean;
}

export function JavaCodeEditor({
  value,
  onChange,
  onReset,
  disabled = false,
}: JavaCodeEditorProps) {
  const lineCount = Math.max(1, value.split('\n').length);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = value.slice(0, start) + '    ' + value.slice(end);
      onChange(updated);
      requestAnimationFrame(() => {
        target.selectionStart = start + 4;
        target.selectionEnd = start + 4;
      });
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#060811]">
      <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#0b1020] px-4 py-2">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="font-mono font-medium text-sky-300">Main.java</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-400">Java OpenJDK</span>
        </div>

        <button
          type="button"
          onClick={onReset}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Template</span>
        </button>
      </div>

      <div className="relative flex flex-1 min-h-[320px] overflow-auto font-mono text-[13px] leading-6">
        <div
          aria-hidden="true"
          className="select-none border-r border-slate-800/70 bg-[#080b16] px-3 py-4 text-right text-slate-600 tabular-nums"
        >
          {Array.from({ length: lineCount }, (_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>
        <textarea
          aria-label="Java source code editor"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="code-editor w-full flex-1 resize-none bg-transparent p-4 text-slate-100 focus:outline-none"
        />
      </div>
    </div>
  );
}
