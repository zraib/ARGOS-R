"use client";

import { useEffect, useState } from "react";
import { pickDesc, pickTitle, type DescriptionProposalInput } from "@/lib/ai/draft";
import { paraphraseIncidentDraft } from "@/lib/ai/llmIncidentDraft";
import type { WizardForm } from "@/lib/incidents/wizard";

// ============================================================================
// Le titre et la description d'un incident.
//
// Ils se proposent d'eux-mêmes et suivent ce qui est saisi (type, lieu, bilan,
// moyens) tant que personne ne les a touchés : un champ corrigé à la main, ou
// reformulé, appartient à son auteur et ne bouge plus. « Revenir à la
// proposition » le rend. Seule la reformulation interroge l'assistant du
// serveur ; muet, il laisse la place à une autre tournure toute faite.
// ============================================================================

type Field = "title" | "desc";
const NOBODY: Record<Field, boolean> = { title: false, desc: false };

export interface Draft {
  /** Les champs que quelqu'un a repris à son compte. */
  own: Record<Field, boolean>;
  busy: Field | null;
  edit: (field: Field, text: string) => void;
  reword: (field: Field) => Promise<void>;
  restore: (field: Field) => void;
  /** Une fiche existante : son titre et sa description sont déjà ceux de quelqu'un. */
  keepAll: () => void;
  reset: () => void;
}

export function useDraft(input: DescriptionProposalInput, form: Pick<WizardForm, Field>, patch: (p: Partial<WizardForm>) => void): Draft {
  const [own, setOwn] = useState(NOBODY);
  const [busy, setBusy] = useState<Field | null>(null);
  const [salt, setSalt] = useState(1);
  const title = input.type ? pickTitle(input, 1) : "";
  const desc = input.type ? pickDesc(input, 1) : "";

  useEffect(() => {
    if (!own.title) patch({ title });
  }, [own.title, title, patch]);
  useEffect(() => {
    if (!own.desc) patch({ desc });
  }, [own.desc, desc, patch]);

  const edit = (field: Field, text: string) => {
    setOwn((o) => ({ ...o, [field]: true }));
    patch({ [field]: text });
  };

  return {
    own,
    busy,
    edit,
    reword: async (field) => {
      if (busy || !input.type) return;
      setBusy(field);
      try {
        setSalt(salt + 1);
        const r = await paraphraseIncidentDraft({ keywords: [], input, currentTitle: form.title, currentDesc: form.desc, field, salt: salt + 1 });
        if (r[field]) edit(field, r[field]);
      } finally {
        setBusy(null);
      }
    },
    restore: (field) => setOwn((o) => ({ ...o, [field]: false })),
    keepAll: () => setOwn({ title: true, desc: true }),
    reset: () => setOwn(NOBODY),
  };
}
