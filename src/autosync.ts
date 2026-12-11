// Automatischer Sync: beim Entsperren, ~10 s nach Änderungen, beim Wechsel in den Hintergrund und beim Sperren.
import { onChange } from './store';
import { loadConfig, syncNow, type SyncConfig } from './sync';

export type SyncState = { status: 'off' | 'idle' | 'syncing' | 'ok' | 'error'; at?: number; error?: string };
let state: SyncState = { status: 'off' };
let cfg: SyncConfig | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;
let again = false;
let unsub: (() => void) | null = null;
const listeners = new Set<(s: SyncState) => void>();
const set = (s: SyncState) => {
  state = s;
  listeners.forEach((f) => f(s));
};
export const onSyncState = (f: (s: SyncState) => void) => (listeners.add(f), f(state), () => listeners.delete(f));

/** Verständlicher Grund zu einer Sync-Fehlermeldung (unbekannte Fehler bleiben unverändert). */
export function syncHint(error = ''): string {
  if (/anderen Tresor/.test(error)) return 'Die Sync-Datei im Daten-Repo gehört zu einem anderen Tresor (andere Passphrase).';
  if (/GitHub 40[134]\b/.test(error)) return 'Der GitHub-Token ist abgelaufen, falsch oder hat keinen Zugriff auf das Daten-Repo – unter Einstellungen neu eintragen.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(error)) return 'Keine Verbindung zu GitHub (offline?).';
  return error;
}

async function once(c: SyncConfig) {
  try {
    await syncNow(c);
  } catch (e) {
    if (/Konflikt/.test((e as Error).message)) await syncNow(c); // Remote hat sich parallel geändert → einmal neu mergen
    else throw e;
  }
}

export function runSync(): Promise<void> {
  if (!cfg) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  const c = cfg;
  set({ ...state, status: 'syncing' });
  running = once(c)
    .then(() => set({ status: 'ok', at: Date.now() }))
    .catch((e) => set({ status: 'error', at: Date.now(), error: (e as Error).message }))
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        schedule(1500);
      }
    });
  return running;
}

export function schedule(ms = 10_000) {
  if (!cfg) return;
  clearTimeout(timer);
  timer = setTimeout(() => void runSync(), ms);
}

const onHide = () => {
  if (document.visibilityState === 'hidden') void runSync();
};

/** Nach dem Entsperren (oder nach Änderung der Sync-Einstellungen) aufrufen. */
export async function startAutoSync() {
  cfg = (await loadConfig()) ?? null;
  if (!cfg) return set({ status: 'off' });
  if (!unsub) {
    unsub = onChange(() => schedule());
    document.addEventListener('visibilitychange', onHide);
  }
  await runSync();
}

/** Vor dem Sperren: ausstehende Änderungen hochladen (braucht keinen Schlüssel – Daten sind verschlüsselt). */
export async function stopAutoSync() {
  clearTimeout(timer);
  if (cfg) await runSync().catch(() => {});
  unsub?.();
  unsub = null;
  document.removeEventListener('visibilitychange', onHide);
  cfg = null;
  set({ status: 'off' });
}
