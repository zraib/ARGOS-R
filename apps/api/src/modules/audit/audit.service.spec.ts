import { createHash } from "node:crypto";
import { AuditMemoryRepository } from "@/modules/audit/audit.memory.repository";
import type { AuditEntry } from "@/modules/audit/audit.repository";
import { AuditService } from "@/modules/audit/audit.service";

/** Un dépôt qui répond comme une base : jamais tout de suite. */
class SlowRepository extends AuditMemoryRepository {
  failOnce = false;
  override async append(entry: AuditEntry): Promise<void> {
    await new Promise((r) => setTimeout(r, 1));
    if (this.failOnce) {
      this.failOnce = false;
      throw new Error("base injoignable");
    }
    await super.append(entry);
  }
}
const geste = (path: string) => ({ actor: "a.berrami", role: "coia", method: "POST", path, status: 201 });

describe("Le journal d'audit", () => {
  it("des gestes simultanés prennent chacun leur rang, et la chaîne reste entière", async () => {
    const audit = new AuditService(new SlowRepository());
    const entries = await Promise.all(["/a", "/b", "/c", "/d"].map((p) => audit.record(geste(p))));
    expect(entries.map((e) => [e.seq, e.path])).toEqual([[1, "/a"], [2, "/b"], [3, "/c"], [4, "/d"]]);
    expect(await audit.verify()).toEqual({ valid: true, count: 4 });
  });

  it("une entrée se relit intacte quand la base range autrement ses détails, une ancienne aussi ; un détail changé la rompt", async () => {
    const repo = new AuditMemoryRepository();
    const audit = new AuditService(repo);
    await audit.record({ ...geste("/a"), meta: { onto: "INC-1", deployed: "m.kettani", changed: true } });
    const [entry] = await repo.all();
    entry.meta = { changed: true, onto: "INC-1", deployed: "m.kettani" };
    expect((await audit.verify()).valid).toBe(true);
    // Signée avant, dans l'ordre où le geste l'écrivait.
    const { hash: _, ...base } = entry;
    entry.hash = createHash("sha256").update(`${base.seq}|${base.ts}|${base.actor}|${base.role}|${base.method}|${base.path}|${base.status}|${base.prevHash}|{"onto":"INC-1","deployed":"m.kettani","changed":true}`).digest("hex");
    expect((await audit.verify()).valid).toBe(true);
    entry.meta = { ...entry.meta, deployed: "h.amrani" };
    expect(await audit.verify()).toEqual({ valid: false, count: 1, brokenAt: 1 });
  });

  it("une écriture manquée se signale, et la suivante passe", async () => {
    const repo = new SlowRepository();
    repo.failOnce = true;
    const audit = new AuditService(repo);
    const [missed, next] = await Promise.allSettled([audit.record(geste("/a")), audit.record(geste("/b"))]);
    expect([missed.status, next.status]).toEqual(["rejected", "fulfilled"]);
    expect(await audit.verify()).toEqual({ valid: true, count: 1 });
  });
});
