// ============================================================================
// IRIS — adaptateurs du stock des hôpitaux de campagne vers le reste de l'API
// ============================================================================

import type { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { FieldStockClock, FieldStockDirectory, FieldStockSites } from "@/modules/field-stock/ports/field-stock.ports";
import { leadLabel } from "@/shared/leads";

export class UsersDirectory implements FieldStockDirectory {
  constructor(private readonly users: Pick<UsersService, "ownProfile">) {}

  nameOf(username: string): string {
    try {
      return leadLabel(this.users.ownProfile(username));
    } catch {
      // Compte absent du registre (jeton de développement) : le matricule.
      return username;
    }
  }
}

export class FieldHospitalSites implements FieldStockSites {
  constructor(private readonly fields: Pick<FieldHospitalsService, "openOf" | "setShort">) {}

  openOf(fieldId: string): boolean | undefined {
    return this.fields.openOf(fieldId);
  }

  changed(fieldId: string | null, short: ReadonlyMap<string, number>): void {
    this.fields.setShort(short, fieldId);
  }
}

export class SystemClock implements FieldStockClock {
  now(): Date {
    return new Date();
  }
}
