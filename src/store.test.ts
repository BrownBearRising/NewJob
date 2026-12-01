import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { deriveKey, newSalt, open, seal } from './crypto';
import { createVault, exportBundle, hasVault, importBundle, list, lock, mergeRows, remove, save, unlock } from './store';

beforeEach(async () => {
  lock();
  await db.records.clear();
  await db.meta.clear();
});

describe('crypto', () => {
  it('seal/open roundtrip, falscher Schlüssel schlägt fehl', async () => {
    const salt = newSalt();
    const k = await deriveKey('korrekte passphrase', salt, 1000);
    const s = await seal(k, { a: 1 });
    expect(await open(k, s)).toEqual({ a: 1 });
    const bad = await deriveKey('falsch falsch', salt, 1000);
    await expect(open(bad, s)).rejects.toThrow();
  });
});

describe('vault', () => {
  it('anlegen, sperren, falsch/richtig entsperren', async () => {
    expect(await hasVault()).toBe(false);
    await createVault('ein langer satz als passphrase');
    lock();
    expect(await unlock('nope nope nope')).toBe(false);
    expect(await unlock('ein langer satz als passphrase')).toBe(true);
  });

  it('Daten liegen verschlüsselt in der DB (kein Klartext)', async () => {
    await createVault('ein langer satz als passphrase');
    await save('job', { title: 'GEHEIMER-TITEL', company: 'X' });
    const raw = JSON.stringify(await db.records.toArray());
    expect(raw).not.toContain('GEHEIMER-TITEL');
    expect((await list<{ title: string }>('job'))[0].title).toBe('GEHEIMER-TITEL');
  });

  it('gesperrt → Zugriff verboten', async () => {
    await createVault('ein langer satz als passphrase');
    lock();
    await expect(list('job')).rejects.toThrow('Gesperrt');
  });

  it('Löschen als Tombstone', async () => {
    await createVault('ein langer satz als passphrase');
    const id = await save('job', { title: 't' });
    await remove(id);
    expect(await list('job')).toHaveLength(0);
    expect((await db.records.get(id))?.deleted).toBe(true);
  });
});

describe('merge/import', () => {
  it('last-write-wins', () => {
    const l = new Map([['a', { id: 'a', type: 't', updatedAt: 5, deleted: false, iv: '', ct: '' }]]);
    const inc = [
      { id: 'a', type: 't', updatedAt: 4, deleted: false, iv: '', ct: '' },
      { id: 'b', type: 't', updatedAt: 1, deleted: false, iv: '', ct: '' },
      { id: 'a', type: 't', updatedAt: 9, deleted: true, iv: '', ct: '' },
    ];
    expect(mergeRows(l, inc).map((r) => `${r.id}${r.updatedAt}`)).toEqual(['b1', 'a9']);
  });

  it('neues Gerät übernimmt Tresor aus Backup und kann mit alter Passphrase entsperren', async () => {
    await createVault('ein langer satz als passphrase');
    await save('job', { title: 'Backup-Job' });
    const bundle = await exportBundle();
    lock();
    await db.records.clear();
    await db.meta.clear();
    const r = await importBundle(bundle);
    expect(r.adoptedVault).toBe(true);
    expect(await unlock('ein langer satz als passphrase')).toBe(true);
    expect((await list<{ title: string }>('job'))[0].title).toBe('Backup-Job');
  });

  it('fremdes Backup (anderes Salz) wird abgelehnt', async () => {
    await createVault('ein langer satz als passphrase');
    const b = await exportBundle();
    await expect(importBundle({ ...b, salt: newSalt() })).rejects.toThrow('anderen Tresor');
  });
});
