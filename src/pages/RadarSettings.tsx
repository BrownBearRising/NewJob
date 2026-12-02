import { useEffect, useState } from 'preact/hooks';
import { DEFAULT_CONFIG, loadRadarConfig, saveRadarConfig } from '../radar/client';
import { validateConfig, type RadarConfig, type RoleCfg } from '../radar/config';
import { CATEGORIES, CATEGORY_LABEL, DEFAULT_PREFS, type Category } from '../radar/companyType';
import { loadConfig } from '../sync';

const csv = (a: string[]) => a.join(', ');
const unCsv = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const val = (e: Event) => (e.target as HTMLInputElement).value;

export function RadarSettings() {
  const [cfg, setCfg] = useState<RadarConfig>(structuredClone(DEFAULT_CONFIG));
  const [sha, setSha] = useState<string>();
  const [msg, setMsg] = useState('');
  const [hasSync, setHasSync] = useState(true);

  useEffect(() => {
    (async () => {
      const c = await loadConfig();
      if (!c) return setHasSync(false);
      try {
        const r = await loadRadarConfig(c);
        setCfg(r.cfg);
        setSha(r.sha);
        setMsg(r.fromRepo ? '' : 'Noch keine Konfiguration im Daten-Repo – Standardwerte geladen.');
      } catch (e) {
        setMsg('Fehler: ' + (e as Error).message);
      }
    })();
  }, []);

  const up = (fn: (c: RadarConfig) => void) => {
    const n = structuredClone(cfg);
    fn(n);
    setCfg(n);
  };
  const setRole = (i: number, patch: Partial<RoleCfg>) => up((c) => Object.assign(c.roles[i], patch));
  const wsum = Object.values(cfg.scoring.weights).reduce((a, b) => a + b, 0);
  const errs = validateConfig(cfg);

  const save = async () => {
    try {
      const c = await loadConfig();
      if (!c) return setMsg('Sync nicht eingerichtet.');
      await saveRadarConfig(c, cfg, sha);
      const r = await loadRadarConfig(c);
      setSha(r.sha);
      setMsg('Gespeichert. Gilt ab dem nächsten Radar-Lauf („Jetzt prüfen“ in der Inbox).');
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };

  const testPush = async () => {
    try {
      const r = await fetch(`${(cfg.notify.ntfy.server || 'https://ntfy.sh').replace(/\/+$/, '')}/${encodeURIComponent(cfg.notify.ntfy.topic.trim())}`, { method: 'POST', body: 'Test vom Bewerbungs-Manager – Push funktioniert.' });
      setMsg(r.ok ? 'Test-Push gesendet – kommt er auf dem Handy an?' : `Fehler: ntfy HTTP ${r.status}`);
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };

  if (!hasSync) return <section><h1>Radar</h1><p class="muted">Bitte zuerst Sync (GitHub-Daten-Repo) in den <a href="#/settings">Einstellungen</a> einrichten.</p></section>;

  return (
    <section>
      <h1>Radar-Einstellungen</h1>
      <p class="muted">Alle Werte sind Startwerte und frei änderbar. Gespeichert wird im privaten Daten-Repo (<code>radar/config.json</code>, Klartext).</p>

      <div class="card">
        <h2>Zielrollen</h2>
        {cfg.roles.map((r, i) => (
          <div class="card">
            <div class="row">
              <input value={r.title} onInput={(e) => setRole(i, { title: val(e) })} placeholder="Rolle" />
              <label class="inline">Gewicht <input type="number" step="0.1" min="0" max="1" value={r.weight} onInput={(e) => setRole(i, { weight: +val(e) })} style="width:70px" /></label>
              <button class="ghost" onClick={() => up((c) => c.roles.splice(i, 1))}>🗑</button>
            </div>
            <label>Synonyme (Komma)<input value={csv(r.synonyms)} onInput={(e) => setRole(i, { synonyms: unCsv(val(e)) })} /></label>
          </div>
        ))}
        <button class="ghost" onClick={() => up((c) => c.roles.push({ title: '', synonyms: [], weight: 1 }))}>+ Rolle</button>
      </div>

      <div class="card">
        <h2>Ort & Gehalt</h2>
        <div class="row">
          <label>Ort<input value={cfg.location.city} onInput={(e) => up((c) => (c.location.city = val(e)))} /></label>
          <label>Radius (km)<input type="number" value={cfg.location.radiusKm} onInput={(e) => up((c) => (c.location.radiusKm = +val(e)))} /></label>
          <label>Remote<select value={cfg.location.remote} onChange={(e) => up((c) => (c.location.remote = val(e) as RadarConfig['location']['remote']))}><option value="no">nein</option><option value="hybrid">Hybrid ok</option><option value="full">komplett remote ok</option></select></label>
        </div>
        <label class="inline"><input type="checkbox" checked={!!cfg.location.allowAbroad} onChange={(e) => up((c) => (c.location.allowAbroad = (e.target as HTMLInputElement).checked))} /> Stellen im Ausland zulassen</label>
        <div class="row">
          <label>Mindestgehalt (€/Jahr)<input type="number" step="1000" value={cfg.salary.minEur} onInput={(e) => up((c) => (c.salary.minEur = +val(e)))} /></label>
          <label class="inline"><input type="checkbox" checked={cfg.salary.strict} onChange={(e) => up((c) => (c.salary.strict = (e.target as HTMLInputElement).checked))} /> streng (unter Minimum verwerfen)</label>
        </div>
      </div>

      <div class="card">
        <h2>Skills & Ausschlüsse</h2>
        <label>Muss-Skills (Komma, leer = keine)<input value={csv(cfg.skills.must)} onInput={(e) => up((c) => (c.skills.must = unCsv(val(e))))} /></label>
        <label>Nice-to-have (Komma)<input value={csv(cfg.skills.nice)} onInput={(e) => up((c) => (c.skills.nice = unCsv(val(e))))} /></label>
        <label>Ausschluss-Stichworte im Titel<input value={csv(cfg.exclude.keywords)} onInput={(e) => up((c) => (c.exclude.keywords = unCsv(val(e))))} /></label>
        <label>Firmen-Blacklist<input value={csv(cfg.exclude.companies)} onInput={(e) => up((c) => (c.exclude.companies = unCsv(val(e))))} /></label>
        <label class="inline"><input type="checkbox" checked={!!cfg.exclude.intermediaries} onChange={(e) => up((c) => (c.exclude.intermediaries = (e.target as HTMLInputElement).checked))} /> Vermittler/Dienstleister ausblenden (sonst nur markiert)</label>
        <label class="inline"><input type="checkbox" checked={cfg.exclude.staffing} onChange={(e) => up((c) => (c.exclude.staffing = (e.target as HTMLInputElement).checked))} /> Zeitarbeit ausschließen</label>
      </div>

      <div class="card">
        <h2>Firmentypen</h2>
        <p class="muted">Punkte werden zum Score addiert (negativ = Abzug). „Ausblenden“ entfernt den Typ ganz. Erkennung: eigene Zuordnung, Merkmale der Bundesagentur (Zeitarbeit/private Vermittlung), Firmenlisten, Anzeigentext.</p>
        {CATEGORIES.map((c) => {
          const prefs = { ...DEFAULT_PREFS, ...cfg.companies };
          return (
            <div class="row">
              <span style="flex:1">{CATEGORY_LABEL[c]}</span>
              <input type="number" style="width:80px" value={prefs.bonus[c] ?? 0} onInput={(e) => up((x) => { const p = { ...DEFAULT_PREFS, ...x.companies }; x.companies = { ...p, bonus: { ...p.bonus, [c]: +val(e) } }; })} />
              <label class="inline"><input type="checkbox" checked={prefs.exclude.includes(c)} onChange={(e) => up((x) => { const p = { ...DEFAULT_PREFS, ...x.companies }; const on = (e.target as HTMLInputElement).checked; x.companies = { ...p, exclude: on ? [...new Set([...p.exclude, c])] : p.exclude.filter((y) => y !== c) }; })} /> ausblenden</label>
            </div>
          );
        })}
        <label>Eigene Zuordnungen (eine pro Zeile: „Firma = typ“, Typen: {CATEGORIES.join(', ')})
          <textarea rows={4} key={sha ?? 'default'} defaultValue={Object.entries({ ...DEFAULT_PREFS, ...cfg.companies }.overrides).map(([k, v]) => `${k} = ${v}`).join('\n')}
            onBlur={(e) => up((x) => { const p = { ...DEFAULT_PREFS, ...x.companies }; const o: Record<string, Category> = {}; for (const l of val(e).split('\n')) { const [k, v] = l.split('=').map((y) => y.trim()); if (k && (CATEGORIES as readonly string[]).includes(v)) o[k] = v as Category; } x.companies = { ...p, overrides: o }; })} />
        </label>
      </div>

      <div class="card">
        <h2>Zielfirmen (eine pro Zeile, optional „Name | Karriere-URL“)</h2>
        <textarea rows={8} value={cfg.watchlist.map((w) => (w.careerUrl ? `${w.name} | ${w.careerUrl}` : w.name)).join('\n')}
          onInput={(e) => up((c) => (c.watchlist = val(e).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [name, careerUrl] = l.split('|').map((x) => x.trim()); return careerUrl ? { name, careerUrl } : { name }; })))} />
      </div>

      <div class="card">
        <h2>Bewertung</h2>
        <div class="row">
          {(Object.keys(cfg.scoring.weights) as (keyof RadarConfig['scoring']['weights'])[]).map((k) => (
            <label>{k}<input type="number" value={cfg.scoring.weights[k]} onInput={(e) => up((c) => (c.scoring.weights[k] = +val(e)))} /></label>
          ))}
        </div>
        <p class={wsum === 100 ? 'muted' : 'error'}>Summe Gewichte: {wsum} (muss 100 sein)</p>
        <div class="row">
          <label>Anzeigen ab Score<input type="number" value={cfg.scoring.thresholds.show} onInput={(e) => up((c) => (c.scoring.thresholds.show = +val(e)))} /></label>
          <label>Top ab<input type="number" value={cfg.scoring.thresholds.top} onInput={(e) => up((c) => (c.scoring.thresholds.top = +val(e)))} /></label>
          <label>Push ab<input type="number" value={cfg.scoring.thresholds.push} onInput={(e) => up((c) => (c.scoring.thresholds.push = +val(e)))} /></label>
          <label>Max. Alter (Tage)<input type="number" value={cfg.scoring.maxAgeDays} onInput={(e) => up((c) => (c.scoring.maxAgeDays = +val(e)))} /></label>
        </div>
      </div>

      <div class="card">
        <h2>Quellen & Benachrichtigung</h2>
        {Object.keys(cfg.sources).map((k) => (
          <label class="inline"><input type="checkbox" checked={cfg.sources[k]} onChange={(e) => up((c) => (c.sources[k] = (e.target as HTMLInputElement).checked))} /> {k}</label>
        ))}
        <label class="inline"><input type="checkbox" checked={cfg.notify.ntfy.enabled} onChange={(e) => up((c) => (c.notify.ntfy.enabled = (e.target as HTMLInputElement).checked))} /> ntfy-Push</label>
        <label>ntfy-Topic (wie ein Passwort geheim halten)<input value={cfg.notify.ntfy.topic} onInput={(e) => up((c) => (c.notify.ntfy.topic = val(e)))} /></label>
        <div class="row">
          <button class="ghost" onClick={() => up((c) => (c.notify.ntfy.topic = 'newjob-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20)))}>Zufälliges Topic erzeugen</button>
          <button class="ghost" disabled={!cfg.notify.ntfy.topic} onClick={testPush}>Test-Push senden</button>
        </div>
        <p class="muted">ntfy-App installieren (Android/iOS), „Thema abonnieren“ und genau dieses Topic eintragen. Push kommt bei neuen Treffern ab Score {cfg.scoring.thresholds.push}, max. {cfg.notify.ntfy.maxPerRun ?? 5} pro Lauf. Gesendet werden nur Titel, Firma, Ort und Link.</p>
        <label class="inline"><input type="checkbox" checked={cfg.notify.email.enabled} onChange={(e) => up((c) => (c.notify.email.enabled = (e.target as HTMLInputElement).checked))} /> E-Mail</label>
        <label class="inline"><input type="checkbox" checked={cfg.ai.enabled} onChange={(e) => up((c) => (c.ai.enabled = (e.target as HTMLInputElement).checked))} /> KI-Bewertung der Top-{cfg.ai.topN}</label>
        <label>KI-Modell<select value={cfg.ai.model ?? 'claude-haiku-5-5'} onChange={(e) => up((c) => (c.ai.model = val(e)))}><option value="claude-haiku-5-5">Haiku 5.5 (günstig)</option><option value="claude-sonnet-5-5">Sonnet 5.5 (genauer, teurer)</option></select></label>
        <label>Hinweis für die KI (optional, z. B. „kein Reiseanteil über 20 %“)<textarea rows={2} value={cfg.ai.profileNote ?? ''} onInput={(e) => up((c) => (c.ai.profileNote = val(e)))} /></label>
        <label>Anteil KI am Gesamtscore (0–1)<input type="number" step="0.1" min="0" max="1" value={cfg.ai.weight ?? 0.4} onInput={(e) => up((c) => (c.ai.weight = +val(e)))} /></label>
        <p class="muted">KI-Bewertung braucht das Secret <code>ANTHROPIC_API_KEY</code> im Daten-Repo, sonst wird sie übersprungen. Push/E-Mail sind noch nicht implementiert (Schalter werden gespeichert).</p>
      </div>

      {errs.length > 0 && <p class="error">{errs.join(' · ')}</p>}
      {msg && <p role="status" class={msg.startsWith('Fehler') ? 'error' : 'muted'}>{msg}</p>}
      <div class="row">
        <button disabled={errs.length > 0} onClick={save}>Speichern</button>
        <button class="ghost" onClick={() => setCfg(structuredClone(DEFAULT_CONFIG))}>Auf Standard zurücksetzen</button>
      </div>
    </section>
  );
}
