"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// ============================================================================
// ARGOS — rendu Markdown des réponses de l'assistant
//
// Module ISOLÉ à dessein. `react-markdown` et ses dépendances (micromark, hast,
// mdast) pèsent ~313 Ko : les importer depuis `Copilot.tsx`, monté sur chaque
// écran par la coquille, rattachait ce poids au bundle de TOUTES les routes —
// pour une modale fermée par défaut.
//
// Séparé ici, le module n'est chargé qu'au premier message de l'assistant,
// c'est-à-dire après ouverture du Copilot ET envoi d'une question. Voir
// docs/archive/PERF_AUDIT.md § F-01.
// ============================================================================

export default function CopilotMarkdown({ children }: { children: string }) {
  return (
    <div className="break-words text-[13px] leading-relaxed text-fg">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
          ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 ps-5 last:mb-0">{children}</ul>,
          ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 ps-5 last:mb-0">{children}</ol>,
          li: ({ children }) => <li className="marker:text-fg-3">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-fg">{children}</strong>,
          a: ({ children, href }) => (
            <a href={href} target="_blank" rel="noreferrer noopener" className="font-medium text-accent underline underline-offset-2">
              {children}
            </a>
          ),
          blockquote: ({ children }) => <blockquote className="my-2 border-s-2 border-accent-fill ps-3 text-fg-2">{children}</blockquote>,
          hr: () => <hr className="my-3 border-line" />,
          // La réponse vit dans un tiroir déjà titré (h2) : ses titres restent
          // des titres pour le lecteur d'écran, mais au gabarit d'un panneau.
          h1: ({ children }) => <h3 className="mb-2 mt-3 text-[15px] font-semibold first:mt-0">{children}</h3>,
          h2: ({ children }) => <h3 className="mb-2 mt-3 text-sm font-semibold first:mt-0">{children}</h3>,
          h3: ({ children }) => <h4 className="mb-1.5 mt-2 text-[13px] font-semibold first:mt-0">{children}</h4>,
          code: ({ children }) => (
            <code className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-xs text-fg">{children}</code>
          ),
          pre: ({ children }) => (
            <pre className="my-2 overflow-x-auto rounded-lg border border-line bg-surface-2 p-2.5 text-xs [&_code]:bg-transparent [&_code]:p-0">{children}</pre>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-surface-2 text-[11px] uppercase tracking-wide text-fg-3">{children}</thead>,
          th: ({ children }) => (
            <th className="whitespace-nowrap border-b border-line px-2.5 py-1.5 text-start font-semibold">{children}</th>
          ),
          tbody: ({ children }) => <tbody className="divide-y divide-line/60">{children}</tbody>,
          tr: ({ children }) => <tr>{children}</tr>,
          td: ({ children }) => <td className="px-2.5 py-1.5 tabular-nums text-fg-2">{children}</td>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
