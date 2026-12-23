import { useEffect, useMemo, useState } from 'preact/hooks';
import { getMeta, setMeta } from '../db';
import { useDocs } from '../hooks';
import { autoStartDue, loadInbox, loadRadarConfig, saveRadarConfig } from '../radar/client';
import { CATEGORIES, CATEGORY_LABEL, DEFAULT_PREFS, type Category } from '../radar/companyType';
import type { Inbox as InboxData, Job as RJob } from '../radar/types';
import { save } from '../store';
import { loadConfig, triggerRadar } from '../sync';
import { goneMarked, isFresh, toTriage, type Hit, type Triage } from '../triage';
import type { Job } from './Jobs';

const REASONS = ['Falsche Branche', 'Zu senior/junior', 'Ort', 'Firma passt nicht', 'Aufgaben passen nicht', 'Gehalt', 'Sonstiges'];
const age = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400_000);
  return d <= 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`;
};

export function Inbox() {
  const [data, setData] = useState<InboxData | null>(null);
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<'neu' | 'alle' | 'gemerkt' | 'verworfen'>('neu');
  const [minScore, setMinScore] = useState(0);
  const [cats, setCats] = useState<Set<Category>>(new Set(CATEGORIES));
  const [asking, setAsking] = useState(''); // Treffer, für den gerade der Grund fürs Verwerfen gewählt wird
  const BIG: Category[] = ['oem', 'konzern', 'zulieferer'];
  const onlyBig = cats.size === BIG.length && BIG.every((c) => cats.has(c));
  const toggleCat = (c: Category) => {
    const n = new Set(cats);
    if (n.has(c)) n.delete(c);
    else n.add(c);
    setCats(n);
  };
  const reclassify = async (j: RJob, cat: Category) => {
    try {
      const c = await loadConfig();
      if (!c) return;
      const r = await loadRadarConfig(c);
      const prefs = { ...DEFAULT_PREFS, ...r.cfg.companies };
      r.cfg.companies = { ...prefs, overrides: { ...prefs.overrides, [j.company.replace(/\s+(gmbh|ag|se|kg|co\.?|& co\.? kg|nl .*)$/i, '').trim()]: cat } };
      await saveRadarConfig(c, r.cfg, r.sha);
      setData((d) => d && { ...d, jobs: d.jobs.map((x) => (x.company === j.company ? { ...x, companyType: cat, companyTypeWhy: 'eigene Zuordnung' } : x)) });
      setMsg(`„${j.company}“ ist jetzt ${CATEGORY_LABEL[cat]}. Der Score passt sich beim nächsten Radar-Lauf an.`);
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };
  const triage = useDocs<Triage>('triage');
  const byId = useMemo(() => new Map(triage.map((t) => [t.jobId, t])), [triage]);

  const load = async () => {
    setMsg('Lade…');
    try {
      const c = await loadConfig();
      if (!c) return setMsg('Bitte zuerst Sync (GitHub-Daten-Repo) in den Einstellungen einrichten.');
      const d = await loadInbox(c);
      setData(d);
      setMsg(d ? '' : 'Noch keine Inbox – Radar im Daten-Repo einrichten und „Jetzt prüfen“ drücken.');
      if (d && autoStartDue(d.generatedAt, (await getMeta<number>('radarAutoStart')) ?? 0)) {
        await setMeta('radarAutoStart', Date.now());
        await triggerRadar(c);
        setMsg('Der Stand ist älter als 3 Stunden, deshalb läuft der Radar jetzt. In etwa 5 Minuten „Neu laden“.');
      }
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };
  useEffect(() => void load(), []);

  const check = async () => {
    try {
      const c = await loadConfig();
      if (!c) return setMsg('Sync nicht eingerichtet.');
      await triggerRadar(c);
      setMsg('Radar gestartet – in etwa 5 Minuten „Neu laden“.');
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };

  const mark = (j: Hit, state: Triage['state'], reason?: string) => save<Triage>('triage', toTriage(j, state, reason), 'triage-' + j.id);

  const apply = async (j: Hit) => {
    const id = await save<Job>('job', { title: j.title, company: j.company, url: j.url, location: j.location, status: 'Vorbereitung', description: j.description, source: j.source ?? 'radar', score: j.score, ai: j.ai });
    await mark(j, 'beworben');
    location.hash = `#/cv?job=${id}`; // weiter zu den Unterlagen dieser Stelle
  };
  const actions = (j: Hit, canMark: boolean) =>
    asking === j.id ? (
      <div class="row">
        <span class="muted">Warum nicht?</span>
        {REASONS.map((r) => <button class="ghost" onClick={() => (setAsking(''), void mark(j, 'verworfen', r))}>{r}</button>)}
        <button class="ghost" onClick={() => setAsking('')}>Abbrechen</button>
      </div>
    ) : (
      <div class="row">
        <button onClick={() => apply(j)}>Bewerben</button>
        {canMark && <button class="ghost" onClick={() => mark(j, 'merken')}>⭐ Merken</button>}
        <button class="ghost" onClick={() => setAsking(j.id)}>✕ Verwerfen</button>
      </div>
    );

  const shown = (data?.jobs ?? []).filter((j) => {
    const t = byId.get(j.id)?.state;
    if ((j.combined ?? j.score ?? 0) < minScore) return false;
    if (j.companyType && !cats.has(j.companyType as Category)) return false;
    if (filter === 'gemerkt') return t === 'merken';
    if (filter === 'verworfen') return t === 'verworfen';
    if (t === 'verworfen' || t === 'beworben') return false;
    return filter === 'alle' || isFresh(j.firstSeen, byId.get(j.id));
  });
  const gone = filter === 'gemerkt' && data ? goneMarked(triage, data.jobs) : [];
  const isSkip = (j: RJob) => (filter === 'neu' || filter === 'alle') && !byId.has(j.id) && j.ai?.recommendation === 'überspringen';
  const skip = shown.filter(isSkip);

  const card = (j: RJob) => {
    const t = byId.get(j.id);
    return (
      <li class="card col">
        <div class="row between">
          <b><a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a></b>
          <span class={'badge ' + ((j.combined ?? j.score ?? 0) >= 70 ? 'hi' : '')}>{j.combined ?? j.score}</span>
        </div>
        <div class="muted">
          {j.company} · {j.location || 'Ort ?'} · {age(j.publishedAt)} · {j.source}
          {isFresh(j.firstSeen, t) && ' · ✨ neu'}{t?.state === 'merken' && ' · ⭐ gemerkt'}
        </div>
        {j.companyType && (
          <div class="row">
            <span class={'chip cat-' + j.companyType} title={j.companyTypeWhy}>{CATEGORY_LABEL[j.companyType as Category] ?? j.companyType}</span>
            <select class="mini" value={j.companyType} title="Firmentyp korrigieren" onChange={(e) => reclassify(j, (e.target as HTMLSelectElement).value as Category)}>
              {CATEGORIES.map((c) => <option value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
          </div>
        )}
        {j.flags?.length ? <div class="row">{j.flags.map((f) => <span class="chip">⚠ {f}</span>)}</div> : null}
        {j.ai && (
          <div class="ai">
            <b>KI {j.ai.fit}</b> · {j.ai.recommendation} – {j.ai.summary}
            {j.ai.missing.length > 0 && <div class="muted">Fehlt: {j.ai.missing.join(', ')}</div>}
            {j.ai.flags.length > 0 && <div class="error">⚠ {j.ai.flags.join(' · ')}</div>}
          </div>
        )}
        <details><summary class="muted">Warum dieser Score?</summary><ul>{j.reasons?.map((r) => <li>{r}</li>)}</ul></details>
        {t?.reason && <div class="muted">Verworfen: {t.reason}</div>}
        {actions(j, true)}
      </li>
    );
  };

  return (
    <section>
      <h1>Inbox</h1>
      <div class="row" style="margin-bottom:12px">
        <button onClick={load}>Neu laden</button>
        <button class="ghost" onClick={check}>Jetzt prüfen</button>
        <a href="#/radar" class="ghost btnlink">⚙ Radar-Einstellungen</a>
        <a href="#/analyse" class="ghost btnlink">📊 Analyse</a>
      </div>
      {msg && <p class={msg.startsWith('Fehler') ? 'error' : 'muted'} role="status">{msg}</p>}
      {data && (
        <>
          <p class="muted">
            Stand {new Date(data.generatedAt).toLocaleString('de-DE')} ·{' '}
            {data.sources.map((s) => (s.ok ? `${s.name}: ${s.count}` : `${s.name}: ⚠ ${s.error}`)).join(' · ')}
          </p>
          {data.drops && (
            <details class="muted" style="margin-bottom:8px"><summary>Warum wurden Anzeigen aussortiert?</summary>
              <ul>{Object.entries(data.drops).map(([src, r]) => (
                <li><b>{src}</b>: {Object.entries(r).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                  <details style="display:inline"><summary style="display:inline">{k} {n}</summary><ul>{(data.dropSamples?.[src]?.[k] ?? []).map((t) => <li>{t}</li>)}</ul></details>
                ))}</li>
              ))}</ul>
            </details>
          )}
          <div class="row" style="margin-bottom:12px">
            {(['neu', 'alle', 'gemerkt', 'verworfen'] as const).map((f) => (
              <button class={filter === f ? '' : 'ghost'} onClick={() => setFilter(f)}>{f}</button>
            ))}
          </div>
          <details style="margin-bottom:12px"><summary class="muted">Filter{(minScore > 0 || cats.size < CATEGORIES.length) && ' (aktiv)'}</summary>
            <div class="row">
              <label class="inline">Min. Score <input type="number" min="0" max="100" value={minScore} onInput={(e) => setMinScore(+(e.target as HTMLInputElement).value)} style="width:70px" /></label>
              <button class={onlyBig ? '' : 'ghost'} onClick={() => setCats(new Set(onlyBig ? CATEGORIES : BIG))}>🏢 nur OEM, Konzerne, Zulieferer</button>
              {CATEGORIES.map((c) => (
                <label class={'inline chip cat-' + c}><input type="checkbox" checked={cats.has(c)} onChange={() => toggleCat(c)} /> {CATEGORY_LABEL[c]} ({(data.jobs ?? []).filter((j) => j.companyType === c).length})</label>
              ))}
            </div>
          </details>
          <ul class="list">
            {shown.filter((j) => !isSkip(j)).map(card)}
            {gone.map((j) => (
              <li class="card col">
                <b><a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a></b>
                <div class="muted">{j.company} · {j.location || 'Ort ?'} · ⭐ gemerkt · nicht mehr in der Radar-Inbox</div>
                {j.description && <details><summary class="muted">Gesicherter Anzeigentext</summary><p style="white-space:pre-wrap">{j.description}</p></details>}
                {actions(j, false)}
              </li>
            ))}
            {skip.length > 0 && (
              <li>
                <details><summary class="muted">Von der KI nicht empfohlen ({skip.length})</summary><ul class="list" style="margin-top:8px">{skip.map(card)}</ul></details>
              </li>
            )}
            {!shown.length && !gone.length && <li class="muted">Keine Treffer in dieser Ansicht.</li>}
          </ul>
        </>
      )}
    </section>
  );
}
