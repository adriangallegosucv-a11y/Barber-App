import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function CopyField({ label, value, copyValue, highlight = false }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = String(copyValue ?? value ?? '').trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
        highlight
          ? 'border-royal-500/55 bg-royal-500/15'
          : 'border-obsidian-700 bg-obsidian-900/90'
      }`}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          {label}
        </p>
        <p
          className={`truncate font-semibold tracking-tight ${
            highlight ? 'text-base text-royal-200' : 'text-sm text-zinc-100'
          }`}
        >
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
          copied
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            : 'border-obsidian-600 bg-obsidian-800 text-zinc-300 hover:border-royal-500/60 hover:text-royal-200'
        }`}
        aria-label={`Copiar ${label}`}
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5" />
            <span>Copiado</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            <span>Copiar</span>
          </>
        )}
      </button>
    </div>
  );
}
