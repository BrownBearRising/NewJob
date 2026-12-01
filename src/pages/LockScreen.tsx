import { useState } from 'preact/hooks';
import { createVault, importBundle, unlock } from '../store';
import { adoptFromRemote } from '../sync';

export function LockScreen({ hasVault }: { hasVault: boolean }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [gh, setGh] = useState({ owner: '', repo: '', token: '' });
  const [showRestore, setShowRestore] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (hasVault) {
        if (!(await unlock(pw))) setErr('Falsche Passphrase.');
      } else {
        if (pw.length < 10) return setErr('Mindestens 10 Zeichen (am besten ein Satz).');
        if (pw !== pw2) return setErr('Passphrasen stimmen nicht überein.');
        await createVault(pw);
      }
    } finally {
      setBusy(false);
    }
  };

  const fromFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      await importBundle(JSON.parse(await f.text()));
      location.reload();
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  const fromGithub = async (e: Event) => {
    e.preventDefault();
    try {
      await adoptFromRemote({ ...gh, path: '' });
      location.reload();
    } catch (x) {
      setErr((x as Error).message);
    }
  };

  return (
    <div class="lock">
      <form class="card" onSubmit={submit}>
        <h1>{hasVault ? 'Entsperren' : 'Tresor anlegen'}</h1>
        <p class="muted">
          {hasVault
            ? 'Deine Daten sind verschlüsselt. Passphrase eingeben.'
            : 'Wähle eine Passphrase. Sie verschlüsselt alle Daten – sie kann NICHT zurückgesetzt werden.'}
        </p>
        <label>Passphrase<input type="password" autocomplete={hasVault ? 'current-password' : 'new-password'} value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} required autofocus /></label>
        {!hasVault && (
          <label>Wiederholen<input type="password" autocomplete="new-password" value={pw2} onInput={(e) => setPw2((e.target as HTMLInputElement).value)} required /></label>
        )}
        {err && <p class="error" role="alert">{err}</p>}
        <button disabled={busy}>{busy ? 'Bitte warten…' : hasVault ? 'Entsperren' : 'Anlegen'}</button>

        {!hasVault && (
          <>
            <button type="button" class="ghost" onClick={() => setShowRestore(!showRestore)}>Bereits Daten? Auf diesem Gerät wiederherstellen</button>
            {showRestore && (
              <div class="restore">
                <label>Backup-Datei<input type="file" accept="application/json,.json" onChange={fromFile} /></label>
                <details>
                  <summary>Aus privatem GitHub-Daten-Repo laden</summary>
                  <label>Besitzer<input value={gh.owner} onInput={(e) => setGh({ ...gh, owner: (e.target as HTMLInputElement).value })} /></label>
                  <label>Repo<input value={gh.repo} onInput={(e) => setGh({ ...gh, repo: (e.target as HTMLInputElement).value })} /></label>
                  <label>Token<input type="password" value={gh.token} onInput={(e) => setGh({ ...gh, token: (e.target as HTMLInputElement).value })} /></label>
                  <button type="button" onClick={fromGithub}>Laden</button>
                </details>
                <p class="muted">Danach mit der Passphrase des ursprünglichen Tresors entsperren.</p>
              </div>
            )}
          </>
        )}
      </form>
    </div>
  );
}
