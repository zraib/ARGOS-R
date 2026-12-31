// ============================================================================
// IRIS — module du centre de communication (voir domain/channels.ts)
// ============================================================================

import { Module } from "@nestjs/common";
import { CommsService } from "@/modules/comms/application/comms.service";
import { CommsController } from "@/modules/comms/http/comms.controller";
import { DomainOperations, RealtimeCommsEvents, StationAttachments, SystemClock } from "@/modules/comms/infrastructure/adapters";
import { AccountsDirectory } from "@/modules/comms/infrastructure/seats";
import { SnapshotCommsStore } from "@/modules/comms/infrastructure/snapshot-comms.store";
import { COMMS_ATTACHMENTS, COMMS_CLOCK, COMMS_DIRECTORY, COMMS_EVENTS, COMMS_OPERATIONS, COMMS_STORE } from "@/modules/comms/ports/comms.ports";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { IamModule } from "@/modules/iam/iam.module";
import { AttachmentsService } from "@/modules/realtime/attachments.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";

@Module({
  imports: [IamModule, DomainModule],
  controllers: [CommsController],
  providers: [
    AccountsDirectory,
    { provide: COMMS_STORE, useFactory: () => new SnapshotCommsStore() },
    { provide: COMMS_DIRECTORY, useExisting: AccountsDirectory },
    { provide: COMMS_OPERATIONS, useFactory: (domain: DomainService) => new DomainOperations(domain), inject: [DomainService] },
    { provide: COMMS_ATTACHMENTS, useFactory: (files: AttachmentsService) => new StationAttachments(files), inject: [AttachmentsService] },
    {
      provide: COMMS_EVENTS,
      useFactory: (notices: NoticesService, rt?: RealtimeService) => new RealtimeCommsEvents(notices, rt),
      inject: [NoticesService, { token: RealtimeService, optional: true }],
    },
    { provide: COMMS_CLOCK, useClass: SystemClock },
    CommsService,
  ],
  exports: [CommsService, AccountsDirectory],
})
export class CommsModule {
  constructor(domain: DomainService, comms: CommsService) {
    // Un incident supprimé emporte ses canaux.
    domain.registerIncidentCascade(async (incidentId) => comms.forgetIncident(incidentId));
  }
}
