// ============================================================================
// IRIS — les relevés de capacité : prendre, garder, servir selon les droits
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  READING_RULES,
  addReading,
  readableHours,
  readableReadings,
  type CapacityReading,
  type ReadableReading,
  type ReadingKey,
  type ReadingsState,
} from "@/modules/capacity-history/domain/readings";
import {
  CAPACITY_SOURCES,
  READINGS_CLOCK,
  READINGS_STORE,
  type CapacitySources,
  type ReadingsClock,
  type ReadingsStore,
} from "@/modules/capacity-history/ports/capacity-history.ports";

/** Les relevés d'une durée, tels qu'un compte peut les lire. */
export interface CapacityHistoryView {
  /** Durée rendue, en heures. */
  hours: number;
  /** Intervalle entre deux relevés automatiques, en minutes. */
  everyMinutes: number;
  /** Du plus ancien au plus récent ; le dernier est l'état du moment. Une série fermée au compte est absente. */
  readings: ReadableReading[];
}

@Injectable()
export class CapacityHistoryService {
  private state: ReadingsState;
  private stop: (() => void) | null = null;

  constructor(
    @Inject(READINGS_STORE) private readonly store: ReadingsStore,
    @Inject(CAPACITY_SOURCES) private readonly sources: CapacitySources,
    @Inject(READINGS_CLOCK) private readonly clock: ReadingsClock,
  ) {
    this.state = store.load();
  }

  /** Prend un relevé tout de suite, puis à intervalle régulier. */
  start(): void {
    this.record();
    this.stop ??= this.clock.every(READING_RULES.everyMinutes * 60_000, () => this.record());
  }

  halt(): void {
    this.stop?.();
    this.stop = null;
  }

  /** Prend un relevé et l'enregistre. */
  record(): void {
    this.write(addReading(this.state.readings, this.reading(), this.clock.now()));
  }

  /** `civil` : le lecteur est un civil, il ne reçoit que la part des moyens civils. */
  view(hours: number | undefined, open: (key: ReadingKey) => boolean, civil = false): CapacityHistoryView {
    const span = readableHours(hours);
    return {
      hours: span,
      everyMinutes: READING_RULES.everyMinutes,
      readings: readableReadings(this.state.readings, this.reading(), span, this.clock.now(), open, civil),
    };
  }

  /** L'état du moment, sous la forme d'un relevé. */
  reading(): CapacityReading {
    return { at: this.clock.now().toISOString(), ...this.sources.current(), civil: this.sources.current("civil") };
  }

  // --- jeu de démonstration -------------------------------------------------

  /** Sème une semaine de démonstration, seulement si la station n'a encore aucun relevé. */
  sowDemo(readings: readonly CapacityReading[]): number {
    if (this.state.readings.length > 0) return 0;
    this.write(readings.map((r) => ({ ...r, seeded: true })));
    return readings.length;
  }

  /** Retire les relevés de démonstration ; rend leur nombre. */
  dropDemo(): number {
    const kept = this.state.readings.filter((r) => !r.seeded);
    const n = this.state.readings.length - kept.length;
    if (n > 0) this.write(kept);
    return n;
  }

  private write(readings: CapacityReading[]): void {
    this.state = { readings };
    this.store.save(this.state);
  }
}
