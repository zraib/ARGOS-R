// ============================================================================
// IRIS — module du relevé des dommages (voir domain/damage.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { DamageService } from "@/modules/damage/application/damage.service";
import { DamageController } from "@/modules/damage/http/damage.controller";
import { RealtimeDamageEvents, SystemClock, UsersDirectory } from "@/modules/damage/infrastructure/adapters";
import { SnapshotDamageStore } from "@/modules/damage/infrastructure/snapshot-damage.store";
import { DAMAGE_CLOCK, DAMAGE_DIRECTORY, DAMAGE_EVENTS, DAMAGE_STORE } from "@/modules/damage/ports/damage.ports";

@Module({
  imports: [IamModule],
  controllers: [DamageController],
  providers: [
    { provide: DAMAGE_STORE, useFactory: () => new SnapshotDamageStore() },
    { provide: DAMAGE_DIRECTORY, useFactory: (users: UsersService) => new UsersDirectory(users), inject: [UsersService] },
    { provide: DAMAGE_EVENTS, useFactory: (rt?: RealtimeService) => new RealtimeDamageEvents(rt), inject: [{ token: RealtimeService, optional: true }] },
    { provide: DAMAGE_CLOCK, useClass: SystemClock },
    DamageService,
  ],
})
export class DamageModule {}
