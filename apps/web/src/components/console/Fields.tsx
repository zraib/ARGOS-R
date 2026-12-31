"use client";

// ============================================================================
// IRIS — les champs d'une fenêtre d'ajout ou de modification
//
// Un libellé, sa saisie, et ce qu'il faut savoir pour la remplir : la même
// présentation partout, à l'intérieur des étapes d'un `ComposerModal`.
// ============================================================================

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console/Composer";

/** Le texte d'aide, ou d'erreur, sous un champ. */
export function FieldNote({ id, error = false, children }: { id?: string; error?: boolean; children: ReactNode }) {
  return (
    <p id={id} role={error ? "alert" : undefined} className={`mt-1.5 text-xs leading-snug ${error ? "font-medium text-red-700 dark:text-danger-400" : "text-fg-3"}`}>
      {children}
    </p>
  );
}

interface Common {
  label: string;
  hint?: ReactNode;
  /** Ce qui ne va pas dans la saisie ; remplace l'aide. */
  error?: string | null;
  className?: string;
  /** Le titre de l'étape dit déjà le libellé : il ne reste que pour un lecteur d'écran. */
  hideLabel?: boolean;
}

function useField(hint: ReactNode, error: string | null | undefined) {
  const id = useId();
  const noted = !!error || !!hint;
  return { id, noteId: `${id}-note`, props: { id, "aria-invalid": error ? true : undefined, "aria-describedby": noted ? `${id}-note` : undefined } };
}

const Note = ({ id, hint, error }: { id: string; hint?: ReactNode; error?: string | null }) =>
  error ? <FieldNote id={id} error>{error}</FieldNote> : hint ? <FieldNote id={id}>{hint}</FieldNote> : null;

export function TextField({
  label,
  hint,
  error,
  className = "",
  hideLabel = false,
  value,
  onChange,
  code = false,
  ...input
}: Common & { value: string; onChange: (v: string) => void; /** Un identifiant : chasse fixe, de gauche à droite. */ code?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className">) {
  const f = useField(hint, error);
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={f.id} className={hideLabel ? "sr-only" : COMPOSE_LABEL}>{label}</label>
      <input dir={code ? "ltr" : "auto"} autoComplete="off" {...input} {...f.props} value={value} onChange={(e) => onChange(e.target.value)} className={`${COMPOSE_INPUT} ${code ? "font-mono tabular-nums placeholder:font-sans" : ""}`} />
      <Note id={f.noteId} hint={hint} error={error} />
    </div>
  );
}

export function AreaField({
  label,
  hint,
  error,
  className = "",
  hideLabel = false,
  value,
  onChange,
  rows = 3,
  maxLength,
  placeholder,
}: Common & { value: string; onChange: (v: string) => void; rows?: number; maxLength?: number; placeholder?: string }) {
  const f = useField(hint, error);
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={f.id} className={hideLabel ? "sr-only" : COMPOSE_LABEL}>{label}</label>
      <textarea dir="auto" {...f.props} rows={rows} maxLength={maxLength} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className={`${COMPOSE_INPUT} resize-y`} />
      <Note id={f.noteId} hint={hint} error={error} />
    </div>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function SelectField({
  label,
  hint,
  error,
  className = "",
  hideLabel = false,
  value,
  onChange,
  options,
  choose,
  none,
  disabled,
}: Common & {
  value: string;
  onChange: (v: string) => void;
  options: readonly Option[];
  /** Tant que rien n'est choisi : la phrase qui invite à choisir. Elle ne revient pas ensuite. */
  choose?: string;
  /** Un choix vide qui a un sens (« Aucun incident »). */
  none?: string;
  disabled?: boolean;
}) {
  const f = useField(hint, error);
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={f.id} className={hideLabel ? "sr-only" : COMPOSE_LABEL}>{label}</label>
      <select {...f.props} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={COMPOSE_INPUT}>
        {none !== undefined ? <option value="">{none}</option> : value === "" && <option value="" disabled>{choose ?? "—"}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <Note id={f.noteId} hint={hint} error={error} />
    </div>
  );
}

/** « 120 → 140 » quand la valeur change, la valeur seule sinon : ce que l'enregistrement modifie se voit. */
export function Delta({ from, to }: { from: ReactNode; to: ReactNode }) {
  if (from === to) return <>{to}</>;
  return (
    <span className="inline-flex flex-wrap items-baseline justify-end gap-x-1.5">
      <span className="text-fg-3 line-through decoration-1">{from}</span>
      <span>{to}</span>
    </span>
  );
}
