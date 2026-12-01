import Dexie, { type Table } from 'dexie';
import type { Sealed } from './crypto';

/** Alle Nutzdaten liegen verschlüsselt in `records`; nur Metadaten sind im Klartext (für Sync/Indizes). */
export interface Row extends Sealed {
  id: string;
  type: string; // z. B. 'job', 'contact'
  updatedAt: number;
  deleted: boolean;
}
export interface Meta {
  key: string;
  value: unknown;
}

class AppDB extends Dexie {
  records!: Table<Row, string>;
  meta!: Table<Meta, string>;
  constructor() {
    super('newjob');
    this.version(1).stores({
      records: 'id, type, updatedAt',
      meta: 'key',
    });
  }
}
export const db = new AppDB();

export const getMeta = async <T,>(key: string): Promise<T | undefined> => (await db.meta.get(key))?.value as T | undefined;
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });
