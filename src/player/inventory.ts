/** 6-slot item bar, one item per slot (SPEC §17, extended for weapons). */
import { isItemId, type ItemId } from '../items/itemDefs';

export const SLOTS = 8;

export class Inventory {
  slots: Array<ItemId | null> = new Array(SLOTS).fill(null);
  selected = 0;

  get held(): ItemId | null {
    return this.slots[this.selected];
  }

  get count(): number {
    return this.slots.filter(Boolean).length;
  }

  has(id: ItemId): boolean {
    return this.slots.includes(id);
  }

  get full(): boolean {
    return this.count >= SLOTS;
  }

  /** Add an item to the first free slot. Returns false if full. */
  add(id: ItemId): boolean {
    const free = this.slots.indexOf(null);
    if (free < 0) return false;
    this.slots[free] = id;
    return true;
  }

  /** Remove and return the item in a slot. */
  take(index: number): ItemId | null {
    const id = this.slots[index];
    this.slots[index] = null;
    return id;
  }

  select(i: number): void {
    this.selected = ((i % SLOTS) + SLOTS) % SLOTS;
  }

  toJSON(): { slots: Array<ItemId | null>; selected: number } {
    return { slots: [...this.slots], selected: this.selected };
  }

  load(data: { slots: Array<ItemId | null>; selected: number }): void {
    this.slots = new Array(SLOTS).fill(null).map((_, i) => {
      const s = data.slots?.[i];
      return isItemId(s) ? s : null;
    });
    this.selected = data.selected ?? 0;
  }
}
