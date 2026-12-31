// ============================================================================
// IRIS — relancer une entité dont le compte rendu se fait attendre (ADR 0075)
//
// La liste des retards disait qui se tait, sans rien permettre : il fallait
// chercher le responsable et lui écrire. Celui qui conduit le relance d'un
// geste. La relance se lit par tous : on ne relance pas dix fois la même
// personne, et elle s'efface quand le compte rendu arrive.
// ============================================================================

import { ConflictException, Injectable, Optional } from "@nestjs/common";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";
import { DomainService } from "@/modules/domain/domain.service";
import type { MissingSitrep, MissingSitrepView, SitrepKind } from "@/modules/domain/domain.types";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";

/** Le temps laissé au responsable avant une nouvelle relance, d'où qu'elle vienne. */
export const REMIND_AGAIN_AFTER_MIN = 10;

type Reminder = { at: string; by: string };

const againAt = (r: Reminder) => Date.parse(r.at) + REMIND_AGAIN_AFTER_MIN * 60_000;

@Injectable()
export class ReportReminders {
  /** La dernière relance de chaque entité (`nature:identifiant`). */
  private readonly sent = new Map(Object.entries(loadDevState<Record<string, Reminder>>("sitrep-reminders", {})));

  constructor(
    private readonly domain: DomainService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  /** Les entités en retard, avec qui en répond et la dernière relance. */
  missing(): MissingSitrepView[] {
    return this.domain.missingSitreps().map((m) => this.view(m));
  }

  /** Relance le responsable d'une entité en retard ; `null` si elle ne l'est pas. */
  remind(kind: SitrepKind, id: string, by: string): MissingSitrepView | null {
    const late = this.domain.missingSitreps().find((m) => m.entityKind === kind && m.entityId === id);
    if (!late) return null;
    const last = this.reminder(late);
    if (last && Date.now() < againAt(last)) {
      throw new ConflictException(`${late.nom} vient d'être relancé par ${accountName(this.users, last.by)}. Laissez-lui le temps de répondre.`);
    }
    this.sent.set(`${kind}:${id}`, { at: new Date().toISOString(), by });
    saveDevState("sitrep-reminders", Object.fromEntries(this.sent));
    this.notices.push(this.users.holdersOf(kind, id), { kind: "sitrep_due", nom: late.nom, byName: accountName(this.users, by), about: [id] });
    this.realtime?.emit({ kind: "reports" });
    return this.view(late);
  }

  /** La dernière relance, si aucun compte rendu n'est arrivé depuis. */
  private reminder(m: MissingSitrep): Reminder | undefined {
    const last = this.sent.get(`${m.entityKind}:${m.entityId}`);
    return last && (m.lastAt === null || last.at > m.lastAt) ? last : undefined;
  }

  private view(m: MissingSitrep): MissingSitrepView {
    const last = this.reminder(m);
    return {
      ...m,
      holders: this.users.holdersOf(m.entityKind, m.entityId).map((u) => accountName(this.users, u)),
      ...(last ? { reminder: { at: last.at, againAt: new Date(againAt(last)).toISOString(), byName: accountName(this.users, last.by) } } : {}),
    };
  }
}
