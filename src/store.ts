import { db, getMeta, setMeta, type Row } from './db';
import { deriveKey, newSalt, open, seal } from './crypto';

let key: CryptoKey | null = null;
const listeners = new Set<() => void>();
export const onChange = (fn: () => void) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((f) => f());

export const isUnlocked = () => key !== null;
export const hasVault = async () => (await getMeta<string>('salt')) !== undefined;
export const lock = () => {
  key = null;
  emit();
};

const CHECK = 'newjob-ok';

/** Legt den Tresor an (erste Nutzung). */
export async function createVault(passphrase: string): Promise<void> {
  const salt = newSalt();
  const k = await deriveKey(passphrase, salt);
  await setMeta('salt', salt);
  await setMeta('check', await seal(k, CHECK));
  key = k;
  emit();
}

/** Entsperrt; false bei falscher Passphrase. */
export async function unlock(passphrase: string): Promise<boolean> {
  const salt = await getMeta<string>('salt');
  const check = await getMeta<Row>('check');
  if (!salt || !check) return false;
  const k = await deriveKey(passphrase, salt);
  try {
    if ((await open<string>(k, check)) !== CHECK) return false;
  } catch {
    return false;
  }
  key = k;
  emit();
  return true;
}

const need = (): CryptoKey => {
  if (!key) throw new Error('Gesperrt');
  return key;
};

export type Doc<T> = T & { id: string; updatedAt: number };

export async function list<T>(type: string): Promise<Doc<T>[]> {
  const k = need();
  const rows = await db.records.where('type').equals(type).filter((r) => !r.deleted).toArray();
  const docs = await Promise.all(rows.map(async (r) => ({ ...(await open<T>(k, r)), id: r.id, updatedAt: r.updatedAt })));
  return docs.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function save<T extends object>(type: string, data: T, id: string = crypto.randomUUID()): Promise<string> {
  const k = need();
  const { id: _i, updatedAt: _u, ...payload } = data as T & { id?: string; updatedAt?: number };
  const sealed = await seal(k, payload);
  await db.records.put({ id, type, updatedAt: Date.now(), deleted: false, ...sealed });
  emit();
  return id;
}

/** Soft-Delete (Tombstone), damit Löschungen beim Sync ankommen. */
export async function remove(id: string): Promise<void> {
  const row = await db.records.get(id);
  if (!row) return;
  await db.records.put({ ...row, deleted: true, updatedAt: Date.now() });
  emit();
}

/** Verschlüsselte Einstellungen (z. B. GitHub-Token). */
export async function saveSecret(name: string, value: unknown): Promise<void> {
  await setMeta(`secret:${name}`, await seal(need(), value));
}
export async function loadSecret<T>(name: string): Promise<T | undefined> {
  const s = await getMeta<Row>(`secret:${name}`);
  return s ? open<T>(need(), s) : undefined;
}

// ---------- Export / Import / Merge (Rows sind bereits verschlüsselt) ----------
export interface Bundle {
  format: 'newjob-backup';
  version: 1;
  salt: string;
  check: Row | unknown;
  rows: Row[];
  exportedAt: number;
}

export async function exportBundle(): Promise<Bundle> {
  return {
    format: 'newjob-backup',
    version: 1,
    salt: (await getMeta<string>('salt'))!,
    check: await getMeta('check'),
    rows: await db.records.toArray(),
    exportedAt: Date.now(),
  };
}

/** Last-write-wins pro Datensatz. Gibt Anzahl übernommener Zeilen zurück. */
export function mergeRows(local: Map<string, Row>, incoming: Row[]): Row[] {
  const take: Row[] = [];
  for (const r of incoming) {
    const l = local.get(r.id);
    if (!l || r.updatedAt > l.updatedAt) take.push(r);
  }
  return take;
}

/**
 * Importiert ein Backup. Gleicher Tresor (gleiches Salz) → Merge.
 * Leere lokale Instanz → Tresor wird vom Backup übernommen (Passphrase des Backups gilt).
 */
export async function importBundle(b: Bundle): Promise<{ merged: number; adoptedVault: boolean }> {
  if (b.format !== 'newjob-backup' || b.version !== 1) throw new Error('Unbekanntes Backup-Format');
  const salt = await getMeta<string>('salt');
  let adopted = false;
  if (!salt) {
    await setMeta('salt', b.salt);
    await setMeta('check', b.check);
    adopted = true;
  } else if (salt !== b.salt) {
    throw new Error('Backup stammt aus einem anderen Tresor (andere Passphrase/Salz).');
  }
  const local = new Map((await db.records.toArray()).map((r) => [r.id, r]));
  const take = mergeRows(local, b.rows);
  await db.records.bulkPut(take);
  if (take.length || adopted) emit(); // kein Ereignis ohne Änderung → keine Sync-Endlosschleife
  return { merged: take.length, adoptedVault: adopted };
}
