import { Injectable } from "@nestjs/common";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { RealtimeService, type Notice, type NoticeInput } from "@/modules/realtime/realtime.service";

// ============================================================================
// ARGOS — alertes adressées (lot #10)
//
// Une alerte n'est pas un message de canal : elle s'adresse à des comptes
// nommés — le wali et le commandant de place d'armes de la région où un
// incident vient d'être déclaré, les administrateurs qu'un compte appelle à
// l'aide pour son mot de passe — et à eux seuls. Elle est POUSSÉE à ceux qui
// sont là (flux temps réel) et GARDÉE pour ceux qui ne le sont pas : un wali
// qui ouvre son poste une heure plus tard la trouve dans sa cloche.
//
// Vit dans le module temps réel, GLOBAL, et non dans le domaine : l'IAM aussi
// adresse des alertes, et le domaine dépend déjà de l'IAM — l'inverse aurait
// fait un cycle. Une alerte est un événement poussé, elle a sa place ici.
//
// Cinquante par compte au plus, les plus récentes d'abord ; enregistrées sous
// le nom `notices` (en base avec DB_DRIVER=postgres ; voir common/dev-store.ts)
// pour qu'un redémarrage de la station ne vide pas les cloches.
// ============================================================================

const KEEP = 50;

@Injectable()
export class NoticesService {
  private readonly parCompte: Map<string, Notice[]>;
  private compteur: number;

  constructor(private readonly realtime: RealtimeService) {
    const saved = loadDevState<{ compteur?: number; parCompte?: Record<string, Notice[]> }>("notices", {});
    this.parCompte = new Map(Object.entries(saved.parCompte ?? {}));
    this.compteur = saved.compteur ?? 0;
  }

  /** Adresse une alerte à ces comptes : gardée pour chacun, poussée à ceux qui sont connectés. */
  push(matricules: readonly string[], notice: NoticeInput): Notice {
    const n: Notice = { ...notice, id: `n${++this.compteur}-${Date.now()}`, at: new Date().toISOString() };
    for (const m of new Set(matricules.map((x) => x.trim().toLowerCase()).filter(Boolean))) {
      const list = this.parCompte.get(m) ?? [];
      list.unshift(n);
      if (list.length > KEEP) list.length = KEEP;
      this.parCompte.set(m, list);
    }
    saveDevState("notices", { compteur: this.compteur, parCompte: Object.fromEntries(this.parCompte) });
    this.realtime.emitTo(matricules, { kind: "notice", notice: n });
    return n;
  }

  /** Les alertes d'un compte, la plus récente d'abord. */
  listFor(matricule: string): Notice[] {
    return this.parCompte.get(matricule.trim().toLowerCase()) ?? [];
  }
}
