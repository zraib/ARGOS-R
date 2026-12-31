import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

const serveur = vi.hoisted(() => ({ getComms: vi.fn(), getChannel: vi.fn(), ackFlash: vi.fn(), sendFlash: vi.fn(), sendReceipt: vi.fn() }));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { createCommsSlice, type CommsSlice } from "@/lib/store/slices/comms";
import type { CommsView, FlashAlert } from "@/lib/types";
import { canal, dernier, fil, message } from "./comms-kit";

const CANAL = "i-inc-1-commun";
const flash = (id: number): FlashAlert => ({ channel: canal(CANAL), message: message(id, { txt: "Évacuez.", flash: { acked: 0, total: 3, mine: true } }) });
const vue = (flashes: FlashAlert[], unread = 1): CommsView => ({ channels: [canal(CANAL, { unread, last: dernier(9) })], invitations: [], flashes });
const poste = () =>
  create<CommsSlice>()((set, get, store) => ({
    ...(createCommsSlice as unknown as (s: typeof set, g: typeof get, a: typeof store) => CommsSlice)(set, get, store),
    ...({ sessionUser: { matricule: "moi" }, chatOpen: [], rtActiveChannel: null, role: "pct_chef" } as object),
  }));

describe("message Flash sur ce poste", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    serveur.sendReceipt.mockResolvedValue({ data: { applied: true } });
  });

  it("dit quand un Flash arrive, pas quand un autre onglet vient de l'accuser", async () => {
    const s = poste();
    serveur.getComms.mockResolvedValue({ data: vue([flash(9)]) });
    expect(await s.getState().onFlash()).toBe(true);
    expect(await s.getState().onFlash()).toBe(false);
    serveur.getComms.mockResolvedValue({ data: vue([]) });
    expect(await s.getState().onFlash()).toBe(false);
    expect(s.getState().comFlashes).toEqual([]);
  });

  it("accuser le lève, dans le fil aussi, et le canal est lu s'il n'attendait que lui", async () => {
    const s = poste();
    s.getState().putComms(vue([flash(9)]));
    s.setState({ comThreads: { [CANAL]: fil([message(9, { flash: { acked: 1, total: 3, mine: true } })]) } });
    serveur.ackFlash.mockResolvedValue({ data: vue([]) });
    expect(await s.getState().ackFlash(CANAL, 9)).toEqual({ ok: true, data: undefined });
    expect(s.getState().comFlashes).toEqual([]);
    expect(s.getState().comThreads[CANAL].messages[0].flash).toEqual({ acked: 1, total: 3 });
    expect(serveur.sendReceipt).toHaveBeenCalledWith(CANAL, "read", 9);
  });

  it("d'autres messages attendaient : les avoir laissés ne les marque pas lus", async () => {
    const s = poste();
    s.getState().putComms(vue([flash(9)], 4));
    serveur.ackFlash.mockResolvedValue({ data: vue([], 4) });
    await s.getState().ackFlash(CANAL, 9);
    expect(serveur.sendReceipt).not.toHaveBeenCalled();
    expect(s.getState().comChannels[0].unread).toBe(4);
  });

  it("liaison coupée : il s'écarte, puis revient avec elle", async () => {
    const s = poste();
    s.getState().putComms(vue([flash(9)]));
    serveur.ackFlash.mockRejectedValue(new Error("hors ligne"));
    expect((await s.getState().ackFlash(CANAL, 9)).ok).toBe(false);
    s.getState().holdFlash(9);
    expect(s.getState().comFlashHeld).toEqual([9]);
    serveur.getComms.mockResolvedValue({ data: vue([flash(9)]) });
    await s.getState().resyncComms();
    expect(s.getState()).toMatchObject({ comFlashHeld: [], comFlashes: [{ message: { id: 9 } }] });
  });
});
