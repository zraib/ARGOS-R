"use client";

import { useId } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { useModules } from "@/lib/store";
import { ID_AUTHORITIES, type IdAuthority } from "@/lib/types";

/** L'autorité qui a signé l'identité d'un corps, et la référence de son acte (réponse 72). */
export function AuthorityFields({ authority, reference, onAuthority, onReference }: { authority: IdAuthority | ""; reference: string; onAuthority: (v: IdAuthority) => void; onReference: (v: string) => void }) {
  const b = useModules().pertes.body;
  const id = useId();
  return (
    <>
      <ChoiceTiles<IdAuthority> label={b.authority} compact columns="grid-cols-2" value={authority} onChange={onAuthority} tiles={ID_AUTHORITIES.map((v) => ({ value: v, title: b.authorities[v] }))} />
      <div>
        <label htmlFor={id} className={COMPOSE_LABEL}>{b.authority_ref}</label>
        <input id={id} dir="auto" maxLength={160} className={COMPOSE_INPUT} placeholder={b.authority_ref_ph} value={reference} onChange={(e) => onReference(e.target.value)} />
      </div>
    </>
  );
}
