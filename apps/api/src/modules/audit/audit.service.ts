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

  private computeHash(e: Omit<AuditEntry, "hash">): string {
    const payload = `${e.seq}|${e.ts}|${e.actor}|${e.role}|${e.method}|${e.path}|${e.status ?? ""}|${e.prevHash}|${JSON.stringify(e.meta ?? {})}`;
    return createHash("sha256").update(payload).digest("hex");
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
      if (this.computeHash(base) !== hash) return { valid: false, count: entries.length, brokenAt: e.seq };
      prevHash = hash;
    }
    return { valid: true, count: entries.length };
  }
}
