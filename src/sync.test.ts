import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onSyncState, startAutoSync, stopAutoSync, type SyncState } from './autosync';
import { b64, unb64 } from './crypto';
import { db } from './db';
import { createVault, exportBundle, list, lock, save, type Bundle } from './store';
import { getFile, saveConfig, syncNow, type SyncConfig } from './sync';

const c: SyncConfig = { owner: 'o', repo: 'r', token: 't', path: '' };
const enc = (s: string) => b64(new TextEncoder().encode(s));
const dec = (s: string) => new TextDecoder().decode(unb64(s));

/** Nachgebaute GitHub-API: `large` = Datei über 1 MB (Contents-API liefert den Inhalt leer, nur die Blob-API hat ihn). */
const gh = { text: null as string | null, rev: 0, large: false, readStatus: 200, putStatus: [] as number[], puts: [] as { content: string; sha?: string }[] };
const res = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const fakeFetch = async (url: string, init?: RequestInit): Promise<Response> => {
  if (init?.method === 'PUT') {
    const body = JSON.parse(init.body as string);
    gh.puts.push(body);
    const status = gh.putStatus.shift() ?? 200;
    if (status === 200) Object.assign(gh, { text: dec(body.content), rev: gh.rev + 1 });
    return res(status);
  }
  if (gh.readStatus !== 200) return res(gh.readStatus);
  if (gh.text === null) return res(404);
  if (url.endsWith(`/git/blobs/sha${gh.rev}`)) return res(200, { content: enc(gh.text), encoding: 'base64' });
  return res(200, { sha: `sha${gh.rev}`, ...(gh.large ? { content: '', encoding: 'none' } : { content: enc(gh.text), encoding: 'base64' }) });
};

beforeEach(async () => {
  lock();
  await db.records.clear();
  await db.meta.clear();
  Object.assign(gh, { text: null, rev: 0, large: false, readStatus: 200, putStatus: [], puts: [] });
  vi.stubGlobal('fetch', fakeFetch);
  await createVault('ein langer satz als passphrase');
});
afterEach(() => vi.unstubAllGlobals());

/** Stand eines zweiten Geräts mit demselben Tresor ins Repo legen, lokal ist er danach weg. */
async function remoteOnly(title: string) {
  await save('job', { title });
  gh.text = JSON.stringify(await exportBundle());
  await db.records.clear();
}

describe('syncNow', () => {
  it('legt die Datei an und schreibt ohne Änderung nicht erneut', async () => {
    await save('job', { title: 'A' });
    expect(await syncNow(c)).toEqual({ pulled: 0, pushed: true });
    expect(await syncNow(c)).toEqual({ pulled: 0, pushed: false });
    expect(gh.puts).toHaveLength(1);
  });

  it.each([false, true])('führt beide Stände zusammen (Datei über 1 MB: %s)', async (large) => {
    await remoteOnly('Handy');
    gh.large = large;
    await save('job', { title: 'Desktop' });
    expect(await syncNow(c)).toEqual({ pulled: 1, pushed: true });
    expect((await list<{ title: string }>('job')).map((j) => j.title).sort()).toEqual(['Desktop', 'Handy']);
    expect(gh.puts[0].sha).toBe('sha0');
    expect((JSON.parse(gh.text!) as Bundle).rows).toHaveLength(2);
  });

  it('schreibt nach einem Lesefehler nichts', async () => {
    await save('job', { title: 'A' });
    gh.readStatus = 500;
    await expect(syncNow(c)).rejects.toThrow('GitHub 500');
    expect(gh.puts).toHaveLength(0);
  });
});

describe('getFile', () => {
  it('liest auch Dateien über 1 MB (z. B. die Radar-Inbox)', async () => {
    Object.assign(gh, { text: '{"größe":1}', large: true });
    expect(await getFile(c, 'radar/inbox.json')).toEqual({ text: '{"größe":1}', sha: 'sha0' });
  });
});

describe('Schreibkonflikt beim automatischen Sync', () => {
  let state: SyncState;
  let off: () => void;
  beforeEach(async () => {
    vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' });
    await saveConfig(c);
    await save('job', { title: 'A' });
    off = onSyncState((s) => (state = s));
  });
  afterEach(async () => {
    off();
    await stopAutoSync();
  });

  it('ein Konflikt → genau ein neuer Versuch, dann in Ordnung', async () => {
    gh.putStatus = [409];
    await startAutoSync();
    expect(gh.puts).toHaveLength(2);
    expect(state.status).toBe('ok');
  });

  it('zweiter Konflikt → Fehler statt Endlosschleife', async () => {
    gh.putStatus = [409, 409];
    await startAutoSync();
    expect(gh.puts).toHaveLength(2);
    expect(state).toMatchObject({ status: 'error', error: expect.stringContaining('Konflikt') });
  });
});
