// Sync über ein privates GitHub-Daten-Repo (Contents-API). Inhalt ist bereits clientseitig verschlüsselt.
import { b64, unb64 } from './crypto';
import { exportBundle, importBundle, loadSecret, saveSecret, type Bundle } from './store';

export interface SyncConfig {
  owner: string;
  repo: string;
  token: string;
  path: string;
  branch?: string;
}
const API = 'https://api.github.com';
const FILE = 'newjob-data.json';

export const loadConfig = () => loadSecret<SyncConfig>('sync');
export const saveConfig = (c: SyncConfig) => saveSecret('sync', { ...c, path: c.path || FILE });

const headers = (c: SyncConfig) => ({
  Authorization: `Bearer ${c.token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});
const url = (c: SyncConfig) =>
  `${API}/repos/${c.owner}/${c.repo}/contents/${c.path || FILE}${c.branch ? `?ref=${encodeURIComponent(c.branch)}` : ''}`;

const toB64 = (s: string) => b64(new TextEncoder().encode(s));
const fromB64 = (s: string) => new TextDecoder().decode(unb64(s.replace(/\n/g, '')));

/** Spike: Erreichbarkeit/CORS/Token/Berechtigung testen. */
export async function testConnection(c: SyncConfig): Promise<string> {
  const r = await fetch(`${API}/repos/${c.owner}/${c.repo}`, { headers: headers(c) });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${r.status === 404 ? 'Repo nicht gefunden oder Token ohne Zugriff' : r.statusText}`);
  const j = await r.json();
  if (!j.private) throw new Error('Das Daten-Repo ist ÖFFENTLICH – bitte privat stellen!');
  if (j.permissions && !j.permissions.push) throw new Error('Token hat keine Schreibrechte (Contents: Read and write)');
  return `OK: ${j.full_name} (privat)`;
}

async function fetchRemote(c: SyncConfig): Promise<{ bundle: Bundle; sha: string } | null> {
  const r = await fetch(url(c), { headers: headers(c) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const j = await r.json();
  return { bundle: JSON.parse(fromB64(j.content)) as Bundle, sha: j.sha as string };
}

/** Zieht Remote-Änderungen, mergt (LWW pro Datensatz) und schreibt das Ergebnis zurück. */
export async function syncNow(c: SyncConfig): Promise<{ pulled: number; pushed: boolean }> {
  const remote = await fetchRemote(c);
  let pulled = 0;
  if (remote) pulled = (await importBundle(remote.bundle)).merged;
  const local = await exportBundle();
  const unchanged = remote && JSON.stringify(remote.bundle.rows) === JSON.stringify(local.rows);
  if (unchanged) return { pulled, pushed: false };
  const body = {
    message: 'sync',
    content: toB64(JSON.stringify(local)),
    ...(remote ? { sha: remote.sha } : {}),
    ...(c.branch ? { branch: c.branch } : {}),
  };
  const r = await fetch(url(c).split('?')[0], { method: 'PUT', headers: { ...headers(c), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 409 || r.status === 422) throw new Error('Konflikt beim Schreiben – bitte erneut synchronisieren.');
  if (!r.ok) throw new Error(`GitHub ${r.status} beim Schreiben`);
  return { pulled, pushed: true };
}

/** Neues Gerät: Tresor aus dem Daten-Repo übernehmen (ohne bestehenden Tresor). */
export async function adoptFromRemote(c: SyncConfig): Promise<number> {
  const remote = await fetchRemote(c);
  if (!remote) throw new Error('Im Daten-Repo liegt noch keine Datei – zuerst auf dem anderen Gerät synchronisieren.');
  return (await importBundle(remote.bundle)).merged;
}
