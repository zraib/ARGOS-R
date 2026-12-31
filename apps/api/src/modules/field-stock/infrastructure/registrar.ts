// ============================================================================
// IRIS — au démarrage, chaque hôpital de campagne apprend ce qui lui manque ;
// une fiche retirée emporte son stock
// ============================================================================

import { Injectable, type OnModuleInit } from "@nestjs/common";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldStockService } from "@/modules/field-stock/application/field-stock.service";

@Injectable()
export class FieldStockRegistrar implements OnModuleInit {
  constructor(
    private readonly fields: FieldHospitalsService,
    private readonly stock: FieldStockService,
  ) {}

  onModuleInit(): void {
    this.stock.announce();
    this.fields.onRemoval((fieldId) => this.stock.forget(fieldId));
  }
}
