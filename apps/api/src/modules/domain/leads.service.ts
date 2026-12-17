// ============================================================================
// IRIS — désigner le responsable d'une capacité (ADR 0035)
//
// L'adaptateur entre les fiches et le registre des comptes : il lit le
// matricule saisi dans une fenêtre (ou la création d'un compte), vérifie que
// le compte existe et n'est pas suspendu, et rend ce que la fiche gardera —
// matricule, nom, grade, heure. Il rend aussi « qui tient quoi » pour les
// responsables désignés, dans la forme que la fiche et la carte lisent déjà.
// ============================================================================

import { BadRequestException, Injectable } from "@nestjs/common";
import { UsersService } from "@/modules/iam/users.service";
import { DomainService } from "@/modules/domain/domain.service";
import { leadRoleOf, type EntityLead, type LeadCandidate } from "@/shared/leads";
import type { Role } from "@/shared/permissions";
import type { Responsible } from "@/shared/responsibilities";

@Injectable()
export class LeadsService {
  constructor(
    private readonly users: UsersService,
    private readonly domain: DomainService,
  ) {}

  /** Les comptes qu'on peut désigner, vus du lecteur. */
  candidates(viewer: Role): LeadCandidate[] {
    return this.users.leadCandidates(viewer);
  }

  /**
   * Lit un matricule saisi : `undefined` (champ absent) ne change rien, une
   * chaîne vide retire la désignation (`null`), un compte inconnu ou suspendu
   * est refusé (400).
   */
  read(matricule: string | null | undefined): EntityLead | null | undefined {
    if (matricule === undefined) return undefined;
    const m = (matricule ?? "").trim();
    if (!m) return null;
    const who = this.users.leadIdentity(m);
    if (!who) throw new BadRequestException(`Responsable : aucun compte actif ne porte le matricule ${m}.`);
    return { matricule: who.matricule, nom: who.nom, ...(who.grade ? { grade: who.grade } : {}), at: new Date().toISOString() };
  }

  /**
   * « Qui tient quoi » pour les responsables désignés : une ligne par
   * capacité, nommée par le rôle qui tient la charge si le compte le tient.
   * Un compte disparu ou invisible du lecteur ne donne pas de ligne.
   */
  responsibles(viewer: Role): Responsible[] {
    const visible = new Map(this.users.leadCandidates(viewer).map((c) => [c.matricule.toLowerCase(), c]));
    const out: Responsible[] = [];
    for (const row of this.domain.leadRows()) {
      const who = visible.get(row.lead.matricule.toLowerCase());
      const role = who ? leadRoleOf(row.kind, who.roles) : undefined;
      if (!who || !role) continue;
      out.push({ kind: row.kind, entityId: row.entityId, role, matricule: who.matricule, nom: who.nom, ...(who.grade ? { grade: who.grade } : {}) });
    }
    return out;
  }
}
