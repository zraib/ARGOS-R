"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FormError, LABEL } from "@/components/responsibility/Shared";

/**
 * La signature d'un geste sur un dossier mortuaire : le mot de passe du compte
 * connecté, exigé par l'API (step-up) pour identifier, corriger ou restituer.
 * Le champ dit pourquoi il est là ; l'erreur vient du serveur (403), jamais
 * d'une vérification locale — le navigateur n'a pas le mot de passe.
 */
export function SignatureField({ value, onChange, error, disabled = false }: { value: string; onChange: (v: string) => void; error?: string | null; disabled?: boolean }) {
  const m = useModules();
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <p className="mb-2.5 flex items-start gap-2 text-xs leading-relaxed text-fg-2">
        <Icon path={UI_ICONS.shield} size={14} className="mt-0.5 shrink-0 text-fg-3" />
        <span>{m.morgue.pw_hint}</span>
      </p>
      <label className="block">
        <span className={LABEL}>{m.morgue.pw_label}</span>
        <input type="password" className={FIELD} value={value} autoComplete="current-password" disabled={disabled} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />
      </label>
      {error && (
        <div className="mt-1.5">
          <FormError>{error}</FormError>
        </div>
      )}
    </div>
  );
}
