"use client";

// ============================================================================
// IRIS — la fenêtre qui se lit
//
// La sœur de `ComposerModal` : une fiche ouverte pour savoir, et pour agir
// dessus. À gauche ce qu'on lit, par sections ; à droite, à la même place que
// l'aperçu d'un ajout, l'essentiel de la fiche, puis les gestes possibles. Un
// geste ouvre sa propre fenêtre, à côté de celle-ci et jamais dedans.
// ============================================================================

import { useId, type ReactNode } from "react";
import Link from "next/link";
import { useDict } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Composer } from "@/components/console/Composer";

export function RecordModal({
  title,
  eyebrow,
  onClose,
  summary,
  actions,
  error,
  size = "xl",
  children,
}: {
  title: string;
  eyebrow: string;
  onClose: () => void;
  /** L'essentiel de la fiche : un `ComposerSummary`. */
  summary?: ReactNode;
  /** Des `RecordAction`, le geste attendu en premier. */
  actions?: ReactNode;
  error?: string | null;
  size?: "lg" | "xl" | "2xl";
  children: ReactNode;
}) {
  const t = useDict();
  return (
    <Modal open title={title} onClose={onClose} size={size}>
      <Composer
        steps={false}
        eyebrow={eyebrow}
        aside={
          <>
            {summary}
            {error && (
              <p role="alert" className="rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400">
                {error}
              </p>
            )}
            <div className="flex flex-col gap-2">
              {actions}
              <button type="button" className="btn-discret cible-tactile w-full justify-center text-sm" onClick={onClose}>
                {t.cp_close}
              </button>
            </div>
          </>
        }
      >
        {children}
      </Composer>
    </Modal>
  );
}

const TONE = { main: "btn-primaire", other: "btn-secondaire", danger: "btn-discret text-red-700 dark:text-danger-400" } as const;

/** L'habit d'un geste de la fiche, pour un bouton qui vit ailleurs. */
export const recordActionClass = (tone: keyof typeof TONE = "other") => `${TONE[tone]} cible-tactile w-full justify-center text-sm`;

/** Un geste de la fiche. `main` : celui qu'on attend ; `danger` : celui qui retire. Avec `href`, il mène à un écran. */
export function RecordAction({ icon, label, tone = "other", disabled, onClick, href }: { icon?: string; label: string; tone?: keyof typeof TONE; disabled?: boolean } & ({ onClick: () => void; href?: undefined } | { href: string; onClick?: undefined })) {
  const inside = (
    <>
      {icon && <Icon path={icon} size={15} />}
      {label}
    </>
  );
  if (href)
    return (
      <Link href={href} className={recordActionClass(tone)}>
        {inside}
      </Link>
    );
  return (
    <button type="button" className={recordActionClass(tone)} disabled={disabled} onClick={onClick}>
      {inside}
    </button>
  );
}

/** Une section de la fiche : son titre, à droite un chiffre qui la résume, puis son contenu. */
export function RecordSection({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={id} className="surtitre">{title}</h3>
        {side && <span className="text-xs text-fg-2">{side}</span>}
      </div>
      {children}
    </section>
  );
}

/** Une phrase à retenir, encadrée : `warn` quand elle appelle un geste. */
export function RecordNote({ warn = false, children }: { warn?: boolean; children: ReactNode }) {
  return <p className={`rounded-xl border px-3.5 py-2.5 text-[13px] leading-relaxed ${warn ? "border-amber-500/40 bg-amber-500/10 text-fg" : "border-line bg-surface-2/60 text-fg-2"}`}>{children}</p>;
}

