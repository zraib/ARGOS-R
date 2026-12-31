import { describe, expect, it } from "vitest";
import { flashRecipients, sortRecipients, withAck } from "@/lib/comms/flash";
import type { ChannelMember, ChannelThread, FlashRecipient } from "@/lib/types";

const person = (matricule: string, role = "far_operations", more: object = {}) => ({ matricule, nom: matricule, initials: "XX", role, side: "military" as const, ...more });
const member = (matricule: string, role?: string, basis: ChannelMember["basis"] = "member") => ({ ...person(matricule, role), basis }) as ChannelMember;

describe("message Flash", () => {
  it("s'adresse aux autres membres ; l'administration n'accuse que là où elle est entrée d'elle-même", () => {
    const all = [member("Chef"), member("a"), member("h", "admin"), member("i", "wali", "invited")];
    expect(flashRecipients({ kind: "common" }, all, "chef").map((p) => p.matricule)).toEqual(["a"]);
    expect(flashRecipients({ kind: "private" }, all, "chef").map((p) => p.matricule)).toEqual(["a", "h"]);
  });

  it("montre d'abord ceux qu'on attend, les connectés en tête", () => {
    const people = [person("vu-tard", undefined, { at: "2026-12-31T10:05:00Z" }), person("absent"), person("vu-tot", undefined, { at: "2026-12-31T10:01:00Z" }), person("present")] as FlashRecipient[];
    expect(sortRecipients(people, (m) => m === "present").map((p) => p.matricule)).toEqual(["present", "absent", "vu-tot", "vu-tard"]);
  });

  it("compte les accusés sans reculer, et ne lève mon attente que par mon accusé", () => {
    const thread = { messages: [{ id: 4, flash: { acked: 2, total: 5, mine: true } }, { id: 5 }] } as unknown as ChannelThread;
    expect(withAck(thread, 4, 1, false).messages[0].flash).toEqual({ acked: 2, total: 5, mine: true });
    expect(withAck(thread, 4, 3, true).messages[0].flash).toEqual({ acked: 3, total: 5 });
    expect(withAck(thread, 5, 1, true).messages[1].flash).toBeUndefined();
  });
});
