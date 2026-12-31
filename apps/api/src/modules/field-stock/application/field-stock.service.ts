// ============================================================================
// IRIS — cas d'usage du stock d'un hôpital de campagne (ADR 0056)
//
// Lire le stock et ses derniers bons ; ouvrir, modifier ou retirer un article ;
// établir un bon. L'auteur est le compte de la session, l'heure celle du
// serveur. Qui tient ce stock est décidé par la route : le responsable de
// l'hôpital de campagne, ou, tant qu'il n'en a pas, ceux qui tiennent sa fiche.
//
// À chaque changement, l'hôpital de campagne apprend combien d'articles lui
// manquent : ceux qui le regardent de loin le voient sans ouvrir son stock.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  STOCK_LIMITS,
  StockNotFoundError,
  addItem,
  compareItems,
  editItem,
  forgetField,
  levelOf,
  recordSlip,
  removeItem,
  shortOf,
  usedSince,
  type FieldStockState,
  type NewSlip,
  type NewStockItem,
  type StockItem,
  type StockItemChange,
  type StockLevel,
  type StockSlip,
} from "@/modules/field-stock/domain/field-stock";
import {
  FIELD_STOCK_CLOCK,
  FIELD_STOCK_DIRECTORY,
  FIELD_STOCK_SITES,
  FIELD_STOCK_STORE,
  type FieldStockClock,
  type FieldStockDirectory,
  type FieldStockSites,
  type FieldStockStore,
} from "@/modules/field-stock/ports/field-stock.ports";

/** Un article, tel que l'écran le reçoit. */
export interface StockItemView extends Omit<StockItem, "seeded" | "fieldId"> {
  level: StockLevel;
  /** Consommé par les soins depuis 24 heures. */
  usedDay: number;
}

export type StockSlipView = Omit<StockSlip, "seeded" | "fieldId" | "by">;

/** Le stock d'un hôpital de campagne. */
export interface FieldStockView {
  fieldId: string;
  /** Ce compte tient ce stock. */
  canKeep: boolean;
  /** Replié, l'hôpital ne peut plus que céder ou compter ce qui reste. */
  open: boolean;
  /** Ce qui manque d'abord. */
  items: StockItemView[];
  /** Les derniers bons, du plus récent au plus ancien. */
  slips: StockSlipView[];
  /** Bons gardés. */
  total: number;
  /** Les demandes dont l'arrivée est notée. */
  received: string[];
}

/** Le compte qui lit ou écrit. */
export interface StockReader {
  username: string;
  canKeep: boolean;
}

const DAY = 24 * 3_600_000;

@Injectable()
export class FieldStockService {
  private state: FieldStockState;

  constructor(
    @Inject(FIELD_STOCK_STORE) private readonly store: FieldStockStore,
    @Inject(FIELD_STOCK_DIRECTORY) private readonly directory: FieldStockDirectory,
    @Inject(FIELD_STOCK_SITES) private readonly sites: FieldStockSites,
    @Inject(FIELD_STOCK_CLOCK) private readonly clock: FieldStockClock,
  ) {
    this.state = store.load();
  }

  /** Au démarrage : dire à chaque hôpital de campagne ce qui lui manque. */
  announce(): void {
    this.sites.changed(null, shortOf(this.state));
  }

  view(fieldId: string, reader: StockReader): FieldStockView {
    const open = this.openOf(fieldId);
    const slips = this.state.slips.filter((s) => s.fieldId === fieldId);
    const used = usedSince(slips, fieldId, new Date(this.clock.now().getTime() - DAY).toISOString());
    return {
      fieldId,
      canKeep: reader.canKeep,
      open,
      items: this.state.items
        .filter((i) => i.fieldId === fieldId)
        .sort(compareItems)
        .map(({ seeded: _seeded, fieldId: _fieldId, ...i }) => ({ ...i, level: levelOf(i), usedDay: used.get(i.id) ?? 0 })),
      slips: slips.slice(0, STOCK_LIMITS.shown).map(({ seeded: _seeded, fieldId: _fieldId, by: _by, ...s }) => s),
      total: slips.length,
      received: slips.flatMap((s) => (s.needId ? [s.needId] : [])),
    };
  }

  /** L'article d'un stock, pour la demande qui le nomme. */
  item(fieldId: string, itemId: string): StockItem | undefined {
    return this.state.items.find((i) => i.id === itemId && i.fieldId === fieldId);
  }

  add(fieldId: string, input: NewStockItem, reader: StockReader): FieldStockView {
    return this.commit(fieldId, reader, (ctx) => addItem(this.state, input, ctx));
  }

  edit(fieldId: string, itemId: string, input: StockItemChange, reader: StockReader): FieldStockView {
    return this.commit(fieldId, reader, (ctx) => editItem(this.state, itemId, input, ctx));
  }

  remove(fieldId: string, itemId: string, reader: StockReader): FieldStockView {
    return this.commit(fieldId, reader, (ctx) => removeItem(this.state, itemId, ctx));
  }

  record(fieldId: string, input: NewSlip, reader: StockReader): FieldStockView {
    return this.commit(fieldId, reader, (ctx) => recordSlip(this.state, input, ctx));
  }

  /** La fiche de l'hôpital de campagne a été retirée. */
  forget(fieldId: string): void {
    if (!this.state.items.some((i) => i.fieldId === fieldId) && !this.state.slips.some((s) => s.fieldId === fieldId)) return;
    this.state = forgetField(this.state, fieldId);
    this.store.save(this.state);
  }

  private openOf(fieldId: string): boolean {
    const open = this.sites.openOf(fieldId);
    if (open === undefined) throw new StockNotFoundError(`Hôpital de campagne ${fieldId} introuvable.`);
    return open;
  }

  private commit(fieldId: string, reader: StockReader, change: (ctx: Parameters<typeof addItem>[2]) => FieldStockState): FieldStockView {
    const open = this.openOf(fieldId);
    this.state = change({
      fieldId,
      open,
      at: this.clock.now().toISOString(),
      actor: { username: reader.username, name: this.directory.nameOf(reader.username) || reader.username },
    });
    this.store.save(this.state);
    this.sites.changed(fieldId, shortOf(this.state));
    return this.view(fieldId, reader);
  }
}
