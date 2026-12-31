// ============================================================================
// IRIS — module du stock des hôpitaux de campagne (voir domain/field-stock.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { FieldHospitalsService } from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldHospitalsModule } from "@/modules/field-hospitals/field-hospitals.module";
import { FieldStockService } from "@/modules/field-stock/application/field-stock.service";
import { FieldStockController } from "@/modules/field-stock/http/field-stock.controller";
import { FieldHospitalSites, SystemClock, UsersDirectory } from "@/modules/field-stock/infrastructure/adapters";
import { FieldStockRegistrar } from "@/modules/field-stock/infrastructure/registrar";
import { SnapshotFieldStockStore } from "@/modules/field-stock/infrastructure/snapshot-field-stock.store";
import { FIELD_STOCK_CLOCK, FIELD_STOCK_DIRECTORY, FIELD_STOCK_SITES, FIELD_STOCK_STORE } from "@/modules/field-stock/ports/field-stock.ports";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";

@Module({
  imports: [IamModule, DomainModule, FieldHospitalsModule],
  controllers: [FieldStockController],
  providers: [
    { provide: FIELD_STOCK_STORE, useFactory: (fields: FieldHospitalsService) => new SnapshotFieldStockStore((id) => fields.deployedAtOf(id)), inject: [FieldHospitalsService] },
    { provide: FIELD_STOCK_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: FIELD_STOCK_SITES, useFactory: (fields: FieldHospitalsService) => new FieldHospitalSites(fields), inject: [FieldHospitalsService] },
    { provide: FIELD_STOCK_CLOCK, useClass: SystemClock },
    FieldStockService,
    FieldStockRegistrar,
  ],
  exports: [FieldStockService],
})
export class FieldStockModule {}
