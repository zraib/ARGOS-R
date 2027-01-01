"use client";

import { useForms } from "@/components/ics/useForms";
import { OperationPick } from "@/components/operations/OperationPick";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { COLLABORATEURS_CIVILS } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";

/** Sans opération choisie : celles en cours, et où en est le dossier de chacune. */
export function FormsIndex() {
  const b = useModules().fiches.board;
  const { n } = useFormat();
  const { board, forms } = useForms();
  const civil = useArgos((s) => COLLABORATEURS_CIVILS.includes(s.role));
  return (
    <OperationPick
      hint={b.pick}
      side={(i) => {
        const mine = forms.filter((f) => f.incidentId === i.id);
        if (mine.length === 0) return !board ? "" : civil ? b.none_open : b.none_yet;
        const review = mine.filter((f) => f.status === "review").length;
        return (
          <>
            <span className="block text-fg">{tpl(b.approved_count, { n: n(mine.filter((f) => f.status === "approved").length) })}</span>
            {review > 0 && <span className="block text-amber-800 dark:text-amber-400">{tpl(b.review_count, { n: n(review) })}</span>}
          </>
        );
      }}
    />
  );
}
