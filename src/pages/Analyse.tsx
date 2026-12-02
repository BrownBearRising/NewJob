import { useEffect, useMemo, useState } from 'preact/hooks';
import { analyze, THEMES, type Status } from '../analysis/themes';
import { cvToText, emptyMaster, type MasterCv } from '../cv/model';
import { loadInbox } from '../radar/client';
import type { Inbox, Job } from '../radar/types';
import { list, save } from '../store';
import { loadConfig } from '../sync';

type Override = 'have' | 'gap' | 'ignore';
const ICON: Record<Status, string> = { ok: '✓', wording: '✍', gap: '⛔' };
const LABEL: Record<Status, string> = { ok: 'im Lebenslauf', wording: 'Formulierung', gap: 'echte Lücke' };

/** Gesamter Lebenslauf-Text inkl. aller Kurzprofile, ohne Ausblendungen. */
const masterText = (m: MasterCv) => cvToText(m, { name: '', headline: '', summaryId: m.summaries[0]?.id ?? '', hidden: {} }) + '\n' + m.summaries.map((s) => s.text).join('\n');

export function Analyse() {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [master, setMaster] = useState<MasterCv | null | undefined>(undefined);
  const [ov, setOv] = useState<Record<string, Override>>({});
  const [minScore, setMinScore] = useState(55);
  const [msg, setMsg] = useState('Lade…');

  useEffect(() => {
    (async () => {
      const ms = await list<MasterCv>('cv-master');
      setMaster(ms[0] ? { ...emptyMaster(), ...ms[0] } : null);
      const notes = await list<{ overrides: Record<string, Override> }>('analysis-note');
      if (notes[0]) setOv(notes[0].overrides ?? {});
      try {
        const c = await loadConfig();
        if (!c) return setMsg('Bitte zuerst Sync einrichten (Einstellungen).');
        const d = await loadInbox(c);
        setInbox(d);
        setMsg(d ? '' : 'Noch keine Inbox – Radar laufen lassen.');
      } catch (e) {
        setMsg('Fehler: ' + (e as Error).message);
      }
    })();
  }, []);

  const jobs = useMemo(() => (inbox?.jobs ?? []).filter((j) => j.fullText && (j.combined ?? j.score ?? 0) >= minScore), [inbox, minScore]);
  const cvText = useMemo(() => (master ? masterText(master) : ''), [master]);
  const rows = useMemo(() => analyze(jobs.map((j) => `${j.title}\n${j.description}`), cvText), [jobs, cvText]);

  const eff = (id: string, auto: Status): Status | 'ignore' => (ov[id] === 'ignore' ? 'ignore' : ov[id] === 'have' ? 'wording' : ov[id] === 'gap' ? 'gap' : auto);
  const setOverride = (id: string, v: Override | '') => {
    const n = { ...ov };
    if (v) n[id] = v;
    else delete n[id];
    setOv(n);
    void save('analysis-note', { overrides: n }, 'analysis-notes');
  };

  // Je Anzeige: wie viele relevante Lücken?
  const perJob = useMemo(() => {
    const st = new Map(rows.map((r) => [r.theme.id, eff(r.theme.id, r.status)]));
    return jobs
      .map((j: Job) => {
        const text = `${j.title}\n${j.description}`;
        const gaps = THEMES.filter((t) => t.job.test(text) && st.get(t.id) === 'gap').map((t) => t.name);
        const words = THEMES.filter((t) => t.job.test(text) && st.get(t.id) === 'wording').map((t) => t.name);
        return { j, gaps, words };
      })
      .sort((a, b) => a.gaps.length - b.gaps.length || (b.j.combined ?? b.j.score ?? 0) - (a.j.combined ?? a.j.score ?? 0));
  }, [jobs, rows, ov]);

  if (master === null) return <section><h1>Analyse</h1><p class="muted">Bitte zuerst den Lebenslauf importieren (Lebenslauf → Master bearbeiten).</p></section>;
  const visible = rows.filter((r) => eff(r.theme.id, r.status) !== 'ignore');
  const group = (s: Status) => visible.filter((r) => eff(r.theme.id, r.status) === s);

  const Block = ({ s, title }: { s: Status; title: string }) => {
    const rs = group(s);
    if (!rs.length) return null;
    return (
      <div class="card">
        <h2>{ICON[s]} {title} ({rs.length})</h2>
        {rs.map((r) => (
          <div class="arow">
            <div class="row between">
              <b>{r.theme.name}</b>
              <span class="badge">{r.count}/{r.total}</span>
            </div>
            {s === 'wording' && r.theme.wording && <div class="muted">{r.theme.wording}</div>}
            {s === 'gap' && r.theme.gap && <div class="muted">{r.theme.gap}</div>}
            {s !== 'ok' && (
              <select value={ov[r.theme.id] ?? ''} onChange={(e) => setOverride(r.theme.id, (e.target as HTMLSelectElement).value as Override | '')}>
                <option value="">automatisch ({LABEL[r.status]})</option>
                <option value="have">Habe ich – Formulierung verbessern</option>
                <option value="gap">Habe ich nicht – echte Lücke</option>
                <option value="ignore">Nicht relevant</option>
              </select>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <section>
      <h1>Analyse: Anzeigen ↔ Lebenslauf</h1>
      <div class="row" style="margin-bottom:8px">
        <a href="#/cv" class="btnlink">← Lebenslauf</a>
        <label class="inline">Mindest-Score <input type="number" min="0" max="100" value={minScore} onInput={(e) => setMinScore(+(e.target as HTMLInputElement).value)} style="width:70px" /></label>
      </div>
      {msg && <p class={msg.startsWith('Fehler') ? 'error' : 'muted'}>{msg}</p>}
      {inbox && (
        <p class="muted">
          Grundlage: {jobs.length} Anzeigen mit Volltext (Score ≥ {minScore}). Häufigkeit zeigt, wie oft etwas in den Anzeigen vorkommt, nicht, wie wichtig es ist.
          Die Auswahl hängt von deinem Radar ab (z. B. kaum Automotive-OEM-Stellen → ASPICE selten).
        </p>
      )}
      {jobs.length > 0 && (
        <>
          <Block s="gap" title="Echte Lücken (Wissen/Nachweis fehlt)" />
          <Block s="wording" title="Formulierung (vermutlich vorhanden, schlecht sichtbar)" />
          <Block s="ok" title="Passt bereits" />

          <div class="card">
            <h2>Anzeigen nach Passung zum Lebenslauf</h2>
            <p class="muted">Weniger echte Lücken = bessere Chancen.</p>
            <ul class="list">
              {perJob.slice(0, 15).map(({ j, gaps, words }) => (
                <li class="arow">
                  <div class="row between"><b><a href={j.url} target="_blank" rel="noopener noreferrer">{j.title}</a></b><span class="badge">{gaps.length} Lücken</span></div>
                  <div class="muted">{j.company}</div>
                  {gaps.length > 0 && <div class="error">⛔ {gaps.join(' · ')}</div>}
                  {words.length > 0 && <div class="muted">✍ {words.join(' · ')}</div>}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
