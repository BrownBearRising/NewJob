// App-seitiger Zugriff auf Radar-Dateien im privaten Daten-Repo
import defaults from '../../radar/config.default.json';
import { getFile, putFile, type SyncConfig } from '../sync';
import { validateConfig, type RadarConfig } from './config';
import type { Inbox } from './types';

export const DEFAULT_CONFIG = defaults as unknown as RadarConfig;

export async function loadInbox(c: SyncConfig): Promise<Inbox | null> {
  const f = await getFile(c, 'radar/inbox.json');
  return f ? (JSON.parse(f.text) as Inbox) : null;
}

const AUTO_START_MS = 3 * 3600_000;
/** Radar beim Öffnen der Inbox selbst starten? Ja, wenn der Stand älter als 3 Stunden ist (GitHub lässt geplante Läufe oft aus),
 *  aber höchstens alle 3 Stunden, damit ein laufender oder fehlgeschlagener Lauf nicht ständig neu angestoßen wird. */
export const autoStartDue = (generatedAt: string, lastStart: number, now = Date.now()): boolean =>
  now - Date.parse(generatedAt) > AUTO_START_MS && now - lastStart > AUTO_START_MS;

export async function loadRadarConfig(c: SyncConfig): Promise<{ cfg: RadarConfig; sha?: string; fromRepo: boolean }> {
  const f = await getFile(c, 'radar/config.json');
  return f ? { cfg: JSON.parse(f.text), sha: f.sha, fromRepo: true } : { cfg: structuredClone(DEFAULT_CONFIG), fromRepo: false };
}

export async function saveRadarConfig(c: SyncConfig, cfg: RadarConfig, sha?: string): Promise<void> {
  const errs = validateConfig(cfg);
  if (errs.length) throw new Error(errs.join('; '));
  await putFile(c, 'radar/config.json', JSON.stringify(cfg, null, 2) + '\n', sha);
}
