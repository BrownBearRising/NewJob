import { describe, expect, it } from 'vitest';
import { syncHint } from './autosync';

describe('syncHint', () => {
  it('erklärt eine Sync-Datei aus einem anderen Tresor', () => {
    expect(syncHint('Backup stammt aus einem anderen Tresor (andere Passphrase/Salz).')).toContain('Sync-Datei im Daten-Repo');
  });

  it('verweist bei 401/403/404 auf den Token', () => {
    for (const e of ['GitHub 401', 'GitHub 403 beim Schreiben', 'GitHub 404 beim Schreiben']) expect(syncHint(e)).toContain('Token');
  });

  it('erkennt fehlende Verbindung (Chrome, Firefox, Safari)', () => {
    for (const e of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed']) expect(syncHint(e)).toContain('Keine Verbindung');
  });

  it('gibt unbekannte Fehler unverändert zurück', () => {
    expect(syncHint('GitHub 500')).toBe('GitHub 500');
    expect(syncHint(undefined)).toBe('');
  });
});
