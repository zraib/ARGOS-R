// ============================================================================
// IRIS — cas d'usage des formulaires ICS
//
// Lire les formulaires, en ouvrir un, modifier sa période et ses rubriques, le
// faire changer d'état, le retirer. L'auteur de chaque geste est le compte de
// la session (nom relu dans le registre des comptes), l'heure est celle du
// serveur : rien de cela ne vient du corps de la requête.
//
// Un formulaire documente un incident : le compte ne lit et ne touche que les
// formulaires des incidents qu'il voit (doctrine de visibilité, que la couche
// HTTP résout en `sees`). Un formulaire hors de sa portée lui est « introuvable »,
// comme un incident qu'il ne voit pas.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  ICS_LIMITS,
  IcsNotFoundError,
  createForm,
  editForm,
  formNumber,
  nextStatuses,
  removeForm,
  removeIncidentForms,
  setFormStatus,
  submitterOf,
  type IcsActor,
  type IcsContentInput,
  type IcsForm,
  type IcsState,
  type IcsStatus,
  type NewIcsFormInput,
} from "@/modules/ics/domain/ics";
import {
  ICS_CLOCK,
  ICS_DIRECTORY,
  ICS_EVENTS,
  ICS_INCIDENTS,
  ICS_STORE,
  type IcsClock,
  type IcsDirectory,
  type IcsEvents,
  type IcsIncidents,
  type IcsStore,
} from "@/modules/ics/ports/ics.ports";

/** Un formulaire tel que l'écran le reçoit (sans le marqueur de démonstration). */
export interface IcsFormView extends Omit<IcsForm, "seeded"> {
  /** Les états où ce compte peut le faire passer ; vide s'il ne fait que le lire. */
  next: IcsStatus[];
}

/** Ce que l'écran reçoit. */
export interface IcsBoardView {
  /** Les formulaires des incidents que le compte voit, le dernier modifié d'abord. */
  forms: IcsFormView[];
  /** Le compte peut ouvrir un formulaire (`ics:create`). */
  canCreate: boolean;
  /** Le compte peut modifier un formulaire et le faire changer d'état (`ics:update`). */
  canEdit: boolean;
  /** Le compte peut retirer un formulaire (`ics:delete`, Super Administrateur). */
  canDelete: boolean;
}

/** Ce que le compte peut faire ici. */
export interface IcsRights {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

/** Le compte qui lit ou agit : son matricule, ses droits, les incidents qu'il voit. */
export interface IcsReader {
  username: string;
  rights: IcsRights;
  sees(incidentId: string): boolean;
  /** Ce texte cite-t-il un moyen que le compte ne voit pas ? Le formulaire se tait alors tout entier (ADR 0041). */
  cites(text: string): boolean;
}

const formId = (n: number) => `FI-${n}`;

@Injectable()
export class IcsService {
  private state: IcsState;

  constructor(
    @Inject(ICS_STORE) private readonly store: IcsStore,
    @Inject(ICS_DIRECTORY) private readonly directory: IcsDirectory,
    @Inject(ICS_INCIDENTS) private readonly incidents: IcsIncidents,
    @Inject(ICS_EVENTS) private readonly events: IcsEvents,
    @Inject(ICS_CLOCK) private readonly clock: IcsClock,
  ) {
    this.state = store.load();
  }

  view(reader: IcsReader): IcsBoardView {
    const forms = this.state.forms
      .filter((f) => this.reads(f, reader))
      .map(({ seeded: _seeded, ...f }) => ({
        ...f,
        next: reader.rights.canEdit ? nextStatuses(f, reader.username) : [],
        sections: { ...f.sections },
        approved: f.approved ? { ...f.approved } : null,
        history: f.history.map((e) => ({ ...e, ...(e.fields ? { fields: [...e.fields] } : {}) })),
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || formNumber(b.id) - formNumber(a.id));
    return { forms, ...reader.rights };
  }

  create(input: NewIcsFormInput, reader: IcsReader): IcsBoardView {
    const incidentId = typeof input.incidentId === "string" ? input.incidentId.trim() : "";
    // Inconnu ou hors de portée : la même réponse, pour ne rien apprendre au
    // compte d'une opération qu'il ne voit pas.
    if (incidentId && (!this.incidents.exists(incidentId) || !reader.sees(incidentId))) {
      throw new IcsNotFoundError(`Incident ${incidentId} inconnu.`);
    }
    const next = createForm(this.state, { ...input, incidentId }, this.actor(reader.username), this.at(), formId(this.state.seq + 1));
    this.commit({ ...next, seq: this.state.seq + 1 });
    return this.view(reader);
  }

  edit(id: string, input: IcsContentInput, reader: IcsReader): IcsBoardView {
    this.visible(id, reader);
    const next = editForm(this.state, id, input, this.actor(reader.username), this.at());
    // Rien n'a changé : rien à inscrire ni à diffuser.
    if (next !== this.state) this.commit(next);
    return this.view(reader);
  }

  setStatus(id: string, status: string, reader: IcsReader, note?: string): IcsBoardView {
    const before = this.visible(id, reader);
    this.commit(setFormStatus(this.state, id, status, this.actor(reader.username), this.at(), note));
    const form = this.state.forms.find((f) => f.id === id);
    if (form) this.events.moved(form, submitterOf(before)?.username);
    return this.view(reader);
  }

  remove(id: string, reader: IcsReader): IcsBoardView {
    this.visible(id, reader);
    this.commit(removeForm(this.state, id));
    return this.view(reader);
  }

  /** Un incident est supprimé : ses formulaires partent avec lui. Rend le nombre retiré. */
  dropIncident(incidentId: string): number {
    const { state, removed } = removeIncidentForms(this.state, incidentId);
    if (removed > 0) this.commit(state);
    return removed;
  }

  /** Des opérateurs ont-ils rédigé des formulaires pour cet incident ? (Les formulaires d'exemple ne comptent pas.) */
  documents(incidentId: string): boolean {
    return this.state.forms.some((f) => f.incidentId === incidentId && f.seeded !== true);
  }

  /** Limites, pour la documentation de l'API et les tests. */
  static readonly limits = ICS_LIMITS;

  /**
   * L'incident est dans la portée du compte, et le formulaire ne cite rien qu'il
   * ne voie pas. Un brouillon reste entre ceux qui rédigent et approuvent : les
   * autres lisent ce qui est soumis ou approuvé (ADR 0093).
   */
  private reads(form: IcsState["forms"][number], reader: IcsReader): boolean {
    const drafts = reader.rights.canCreate || reader.rights.canEdit;
    return reader.sees(form.incidentId) && (drafts || form.status !== "draft") && !reader.cites(JSON.stringify([form.period, form.sections, form.history.map((e) => e.note)]));
  }

  /** Le formulaire existe et le compte le lit ; sinon, introuvable. */
  private visible(id: string, reader: IcsReader): IcsForm {
    const form = this.state.forms.find((f) => f.id === id);
    if (!form || !this.reads(form, reader)) throw new IcsNotFoundError(`Formulaire ${id} introuvable.`);
    return form;
  }

  private actor(username: string): IcsActor {
    return { username, name: this.directory.nameOf(username) || username };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  private commit(next: IcsState): void {
    this.state = next;
    this.store.save(this.state);
    this.events.changed();
  }
}
