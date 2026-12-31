// ============================================================================
// IRIS — adaptateurs du centre de communication vers le reste de l'API
// ============================================================================

import type { Operation } from "@/modules/comms/domain/channels";
import type { CommsAttachments, CommsClock, CommsEvents, CommsOperations } from "@/modules/comms/ports/comms.ports";
import type { DomainService } from "@/modules/domain/domain.service";
import type { AttachmentsService } from "@/modules/realtime/attachments.service";
import type { NoticesService } from "@/modules/realtime/notices.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";

export class DomainOperations implements CommsOperations {
  constructor(private readonly domain: Pick<DomainService, "listIncidents">) {}

  list(): Operation[] {
    return this.domain
      .listIncidents()
      .map((inc) => {
        const far = inc.command?.far;
        return {
          id: inc.id,
          titre: inc.titre,
          region: inc.region,
          closed: inc.st === "closed" || !!inc.archived,
          ...(far ? { far: { base: far.leadId ?? inc.id, ended: !!far.ended } } : {}),
          tactical: (inc.command?.tactical ?? []).map((t) => ({
            id: t.id, ...(t.zone ? { zone: t.zone } : {}), seats: t.seats.map((s) => s.matricule.toLowerCase()),
          })),
        };
      })
      .sort((a, b) => b.id.localeCompare(a.id, "fr", { numeric: true }));
  }
}

export class StationAttachments implements CommsAttachments {
  constructor(private readonly files: Pick<AttachmentsService, "find">) {}

  find(id: string) {
    const a = this.files.find(id);
    return a ? { id: a.id, name: a.name, mime: a.mime, bytes: a.bytes, by: a.by } : undefined;
  }
}

export class RealtimeCommsEvents implements CommsEvents {
  constructor(
    private readonly notices: Pick<NoticesService, "push">,
    private readonly realtime?: Pick<RealtimeService, "emitTo">,
  ) {}

  message(to: readonly string[], channelId: string, message: unknown): void {
    this.realtime?.emitTo(to, { kind: "message", channelId, message });
  }

  erased(to: readonly string[], channelId: string, messageId: number, at: string): void {
    this.realtime?.emitTo(to, { kind: "messageErased", channelId, messageId, at });
  }

  channels(to: readonly string[], channelId: string): void {
    this.realtime?.emitTo(to, { kind: "channel", channelId });
  }

  receipt(to: readonly string[], channelId: string, by: string, state: "delivered" | "read", upToId: number): void {
    this.realtime?.emitTo(to, { kind: "receipt", channelId, by, state, upToId });
  }

  typing(to: readonly string[], channelId: string, matricule: string, nom: string): void {
    this.realtime?.emitTo(to, { kind: "typing", channelId, matricule, nom });
  }

  flash(to: readonly string[], channelId: string, messageId: number): void {
    this.realtime?.emitTo(to, { kind: "flash", channelId, messageId });
  }

  acked(to: readonly string[], channelId: string, messageId: number, by: string, count: number): void {
    this.realtime?.emitTo(to, { kind: "flashAck", channelId, messageId, by, acked: count });
  }

  invited(to: readonly string[], channelId: string, name: string, byName: string): void {
    this.notices.push(to, { kind: "channel_invite", channelId, name, byName });
  }
}

export class SystemClock implements CommsClock {
  now(): Date {
    return new Date();
  }
}
