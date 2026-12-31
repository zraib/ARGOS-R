import { Inject, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { AUDIT_REPOSITORY, type AuditEntry, type AuditInput, type AuditRepository } from "@/modules/audit/audit.repository";

const GENESIS = "0".repeat(64);

/** Résultat de la vérification de la chaîne d'audit. */
export interface AuditVerification {
  /** La chaîne est intacte. */
  valid: boolean;
  /** Nombre d'entrées vérifiées. */
  count: number;
  /** Rang (`seq`) de la première entrée dont le chaînage est rompu. */
  brokenAt?: number;
}

/** Les mêmes détails donnent le même texte, quel que soit l'ordre de leurs clés : PostgreSQL les range à sa façon. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );

/** Détails d'une entrée ancienne, au plus, dont on essaie tous les ordres. */
const OLD_DETAILS = 6;
const orders = (keys: readonly string[]): string[][] => (keys.length < 2 ? [[...keys]] : keys.flatMap((k) => orders(keys.filter((x) => x !== k)).map((rest) => [k, ...rest])));

/**
 * Journal d'audit append-only et infalsifiable (chaîné par hash) — MASTER_PLAN
 * §4.3. Chaque ligne inclut le hash de la précédente ; toute altération casse la
 * chaîne, détectable par `verify()`. Le stockage est abstrait par un dépôt
 * (in-memory en Phase 0, table PostgreSQL `audit_log` en production).
 *
 * Une entrée s'enchaîne à la précédente : deux gestes simultanés s'écrivent l'un
 * APRÈS l'autre, sans quoi ils prendraient le même rang. Une seule API tient le
 * journal d'une station ; la file du processus suffit.
 */
@Injectable()
export class AuditService {
  constructor(@Inject(AUDIT_REPOSITORY) private readonly repo: AuditRepository) {}

  private computeHash(e: Omit<AuditEntry, "hash">, details = canonical(e.meta ?? {})): string {
    const payload = `${e.seq}|${e.ts}|${e.actor}|${e.role}|${e.method}|${e.path}|${e.status ?? ""}|${e.prevHash}|${details}`;
    return createHash("sha256").update(payload).digest("hex");
  }

  /**
   * L'entrée porte-t-elle bien sa signature ? Les premières se signaient dans
   * l'ordre où le geste écrivait ses détails, que la base ne garde pas : on les
   * essaie tous, sans quoi une chaîne intacte passerait pour altérée.
   */
  private signed(base: Omit<AuditEntry, "hash">, hash: string): boolean {
    if (this.computeHash(base) === hash) return true;
    const meta = base.meta ?? {};
    const keys = Object.keys(meta);
    if (keys.length < 2 || keys.length > OLD_DETAILS) return false;
    return orders(keys).some((order) => this.computeHash(base, JSON.stringify(Object.fromEntries(order.map((k) => [k, meta[k]])))) === hash);
  }

  private last: Promise<unknown> = Promise.resolve();

  record(input: AuditInput): Promise<AuditEntry> {
    const entry = this.last.then(() => this.append(input));
    // Une écriture manquée se signale à celui qui l'a demandée, sans bloquer les suivantes.
    this.last = entry.catch(() => undefined);
    return entry;
  }

  private async append(input: AuditInput): Promise<AuditEntry> {
    const count = await this.repo.count();
    const prevHash = (await this.repo.lastHash()) ?? GENESIS;
    const base: Omit<AuditEntry, "hash"> = {
      seq: count + 1,
      ts: new Date().toISOString(),
      actor: input.actor,
      role: input.role,
      method: input.method,
      path: input.path,
      status: input.status,
      prevHash,
      meta: input.meta,
    };
    const entry: AuditEntry = { ...base, hash: this.computeHash(base) };
    await this.repo.append(entry);
    return entry;
  }

  async list(limit = 100): Promise<AuditEntry[]> {
    return this.repo.list(limit);
  }

  /** Recalcule toute la chaîne : détecte insertion, suppression ou modification. */
  async verify(): Promise<AuditVerification> {
    const entries = await this.repo.all();
    let prevHash = GENESIS;
    for (const e of entries) {
      const { hash, ...base } = e;
      if (base.prevHash !== prevHash) return { valid: false, count: entries.length, brokenAt: e.seq };
      if (!this.signed(base, hash)) return { valid: false, count: entries.length, brokenAt: e.seq };
      prevHash = hash;
    }
    return { valid: true, count: entries.length };
  }
}
