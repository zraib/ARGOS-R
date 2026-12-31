"use client";

// ============================================================================
// IRIS — la fiche d'un hôpital de campagne, lue et tenue (ADR 0040, 0043)
//
// Une seule fiche, rattachée ou autonome : `/field-hospitals/:fid/record`. Le
// flux temps réel relit le réseau ouvert (`fieldHosps`) à chaque changement :
// la fiche se relit avec lui. Le responsable d'un établissement tient les
// siens par la route de son établissement, les autres comptes par la fiche ;
// celui qui déploie sans tenir de fiche, le COIA, suit par sa propre route.
// ============================================================================

import { useCallback, useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import type { FieldHospitalChangeBody } from "@/lib/api-client";
import type { components } from "@/lib/api-client/openapi";
import { useResponsibility } from "@/lib/responsibility";
import { useCan } from "@/lib/usePermissions";
import { failureText } from "@/components/field-hospitals/FieldParts";
import type { FieldFailure } from "@/lib/store/slices/field-hospitals";

export type FieldRecordView = components["schemas"]["FieldRecordView"];

export function useFieldRecord(fid: string): { record: FieldRecordView | null; absent: boolean; reload: () => Promise<void> } {
  const [record, setRecord] = useState<FieldRecordView | null>(null);
  const [absent, setAbsent] = useState(false);
  const network = useArgos((s) => s.fieldHosps);
  const reload = useCallback(async () => {
    try {
      const res = await api.getFieldRecord(fid);
      if (res.data) setRecord(res.data);
      else if (res.response.status === 404 || res.response.status === 403) setAbsent(true);
    } catch {
      /* serveur muet : la dernière fiche lue reste affichée */
    }
  }, [fid]);
  useEffect(() => {
    void reload();
  }, [reload, network]);
  return { record, absent, reload };
}

const reasonOf = (status: number): FieldFailure =>
  status === 409 ? "conflict" : status === 400 ? "invalid" : status === 404 ? "missing" : status === 401 || status === 403 ? "denied" : "network";

export type FieldReply = { data?: unknown; error?: unknown; response: { status: number; ok: boolean } };

/** Écrire sur un hôpital de campagne par la route ouverte à ce compte. */
export function useFieldWriter(): (fid: string, body: FieldHospitalChangeBody) => Promise<FieldReply> {
  const writes = useCan("hospinet:update");
  const mine = useResponsibility();
  const ofHospital = mine.kind === "hospital" ? mine.entityId : null;
  return useCallback(
    (fid, body) => {
      if (ofHospital) return api.updateFieldHospital(ofHospital, fid, body);
      if (writes) return api.updateFieldRecord(fid, body);
      const { statut, lead, incidentId } = body;
      return api.followFieldDeployment(fid, { statut, lead, incidentId });
    },
    [writes, ofHospital],
  );
}

/** Un geste sur la fiche, puis la relecture ; `error` porte la phrase du refus. */
export function useFieldGesture(record: FieldRecordView, onDone: () => Promise<void> | void) {
  const f = useModules().capacite.fieldHosp;
  const write = useFieldWriter();
  const reloadNetwork = useArgos((s) => s.reloadFieldNetwork);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { id, hid } = record.field;

  const run = async (call: () => Promise<FieldReply>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const res = await call();
      if (!res.response.ok) {
        const message = (res.error as { message?: unknown } | undefined)?.message;
        setError(failureText({ ok: false, reason: reasonOf(res.response.status), ...(typeof message === "string" ? { message } : {}) }, f));
        return false;
      }
      await onDone();
      void reloadNetwork();
      return true;
    } catch {
      setError(f.err_network);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    error,
    setError,
    save: (body: FieldHospitalChangeBody) => run(() => write(id, body)),
    remove: () => run(() => (hid ? api.removeFieldHospital(hid, id) : api.removeStandaloneField(id))),
  };
}
