// ============================================================================
// IRIS — module des salles vocales (voir domain/room.ts)
// ============================================================================

import { Logger, Module } from "@nestjs/common";
import { CommsService } from "@/modules/comms/application/comms.service";
import { CommsModule } from "@/modules/comms/comms.module";
import { AccountsDirectory } from "@/modules/comms/infrastructure/seats";
import { RealtimeService } from "@/modules/realtime/realtime.service";
import { VoiceService } from "@/modules/voice/application/voice.service";
import { VoiceController } from "@/modules/voice/http/voice.controller";
import {
  CommsVoiceDirectory,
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
  imports: [CommsModule],
  controllers: [VoiceController],
  providers: [
    { provide: VOICE_CHANNELS, useExisting: CommsService },
    { provide: VOICE_DIRECTORY, useFactory: (accounts: AccountsDirectory) => new CommsVoiceDirectory(accounts), inject: [AccountsDirectory] },
    {
      provide: VOICE_EVENTS,
      useFactory: (comms: CommsService, rt?: RealtimeService) => new RealtimeVoiceEvents(comms, rt),
      inject: [CommsService, { token: RealtimeService, optional: true }],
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
