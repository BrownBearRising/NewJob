import { useEffect, useState } from 'preact/hooks';
import { exportBundle, importBundle } from '../store';
import { loadConfig, saveConfig, syncNow, testConnection, type SyncConfig } from '../sync';
import { startAutoSync } from '../autosync';

export function Settings() {
  const [cfg, setCfg] = useState<SyncConfig>({ owner: '', repo: '', token: '', path: '' });
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<string>) => {
    setMsg('…');
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };
  useEffect(() => {
    loadConfig().then((c) => c && setCfg(c));
  }, []);
  const set = (k: keyof SyncConfig) => (e: Event) => setCfg({ ...cfg, [k]: (e.target as HTMLInputElement).value.trim() });

  const download = async () => {
    const b = await exportBundle();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }));
    a.download = `${new Date().toISOString().slice(0, 10)}.nj-backup.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const upload = (e: Event) =>
    run(async () => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return '';
      const r = await importBundle(JSON.parse(await f.text()));
      return `${r.merged} Datensätze übernommen.`;
    });

  return (
    <section>
      <h1>Einstellungen</h1>

      <div class="card">
        <h2>Backup</h2>
        <p class="muted">Die Datei ist verschlüsselt (nur mit deiner Passphrase lesbar).</p>
        <div class="row">
          <button onClick={download}>Verschlüsseltes Backup laden</button>
          <label class="file">Importieren<input type="file" accept="application/json,.json" onChange={upload} /></label>
        </div>
      </div>

      <div class="card">
        <h2>Sync (privates GitHub-Daten-Repo)</h2>
        <p class="muted">
          Eigenes <b>privates</b> Repo anlegen, Fine-grained Token (nur dieses Repo, „Contents: Read and write“) erzeugen.
          Das Token wird verschlüsselt auf diesem Gerät gespeichert. Danach synchronisiert die App automatisch (beim Öffnen, nach Änderungen, beim Sperren); Status oben rechts.
        </p>
        <label>Besitzer<input value={cfg.owner} onInput={set('owner')} placeholder="BrownBearRising" /></label>
        <label>Repo<input value={cfg.repo} onInput={set('repo')} placeholder="NewJob-data" /></label>
        <label>Token<input type="password" value={cfg.token} onInput={set('token')} autocomplete="off" /></label>
        <div class="row">
          <button class="ghost" onClick={() => run(async () => (await saveConfig(cfg), await startAutoSync(), 'Gespeichert. Automatischer Sync ist aktiv.'))}>Speichern</button>
          <button class="ghost" onClick={() => run(() => testConnection(cfg))}>Verbindung testen</button>
          <button onClick={() => run(async () => { await saveConfig(cfg); const r = await syncNow(cfg); void startAutoSync(); return `Sync fertig: ${r.pulled} empfangen${r.pushed ? ', Stand hochgeladen' : ', nichts zu senden'}.`; })}>Jetzt synchronisieren</button>
        </div>
      </div>
      {msg && <p role="status" class={msg.startsWith('Fehler') ? 'error' : 'muted'}>{msg}</p>}
    </section>
  );
}
