// ============================================================================
// IRIS — module des salles vocales (voir domain/room.ts)
// ============================================================================

import { Logger, Module } from "@nestjs/common";
import { CommsService } from "@/modules/domain/comms.service";
import { DomainModule } from "@/modules/domain/domain.module";
import { IamModule } from "@/modules/iam/iam.module";
import { UsersService } from "@/modules/iam/users.service";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { VoiceService } from "@/modules/voice/application/voice.service";
import { VoiceController } from "@/modules/voice/http/voice.controller";
import {
  CommsDirectory,
  CommsVoiceChannels,
  RealtimeVoiceEvents,
  RealtimeVoicePresence,
  SystemVoiceClock,
  voiceConfigFromEnv,
} from "@/modules/voice/infrastructure/adapters";
import {
  VOICE_CHANNELS,
  VOICE_CLOCK,
  VOICE_CONFIG,
  VOICE_DIRECTORY,
  VOICE_EVENTS,
  VOICE_PRESENCE,
} from "@/modules/voice/ports/voice.ports";

const logger = new Logger("Voice");

@Module({
  imports: [IamModule, DomainModule],
  controllers: [VoiceController],
  providers: [
    { provide: VOICE_CHANNELS, useFactory: (comms: CommsService) => new CommsVoiceChannels(comms), inject: [CommsService] },
    { provide: VOICE_DIRECTORY, useFactory: (users: UsersService) => new CommsDirectory(users), inject: [UsersService] },
    {
      provide: VOICE_EVENTS,
      useFactory: (rt?: RealtimeService) => new RealtimeVoiceEvents(rt),
      inject: [{ token: RealtimeService, optional: true }],
    },
    {
      provide: VOICE_PRESENCE,
      useFactory: (rt?: RealtimeService) => new RealtimeVoicePresence(rt),
      inject: [{ token: RealtimeService, optional: true }],
    },
    { provide: VOICE_CLOCK, useClass: SystemVoiceClock },
    { provide: VOICE_CONFIG, useFactory: () => voiceConfigFromEnv(process.env, (m) => logger.warn(m)) },
    VoiceService,
  ],
})
export class VoiceModule {}
