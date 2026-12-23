import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { assessKeywords, loadAiConfig, screenCv, tailorVariant, type AiConfig, type KeywordAssessment, type Tailoring } from '../ai';
import { checkCv } from '../cv/checks';
import { cvToText, emptyMaster, fileBase, move, uid, type Bullet, type CvVariant, type MasterCv } from '../cv/model';
import { bulletsText, linesToBullets, linesToSkills, skillsText } from '../cv/review';
import { jobKeywords } from '../cv/status';
import { applyKeyword, jobVariant } from '../cv/tailor';
import type { ReqStatus, ScreenResult } from '../cv/screen';
import { useDocs } from '../hooks';
import { loadInbox } from '../radar/client';
import { routeParams } from '../router';
import type { Job as RadarJob } from '../radar/types';
import { list, remove, save } from '../store';
import { deleteFile, getFile, loadConfig } from '../sync';
import type { Job } from './Jobs';
import { AskClaude } from './AskClaude';
import { Letters, Mappe } from './Letter';
import { MarkSent } from './MarkSent';
import { MasterWizard } from './MasterWizard';
import type { LetterTemplate } from '../cv/letter';

const val = (e: Event) => (e.target as HTMLInputElement).value;
const MASTER_ID = 'cv-master';
const IMPORT_PATH = 'import/master-cv.json';

function useMaster() {
  const [m, setM] = useState<MasterCv | null>(null);
  const loaded = useRef(false);
  useEffect(() => {
    list<MasterCv>('cv-master').then((d) => {
      setM(d[0] ? { ...emptyMaster(), ...d[0] } : emptyMaster());
      loaded.current = true;
    });
  }, []);
  const timer = useRef<number>();
  const update = (fn: (m: MasterCv) => void) => {
    setM((old) => {
      const n = structuredClone(old!);
      fn(n);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void save('cv-master', n, MASTER_ID), 500);
      return n;
    });
  };
  const replace = (n: MasterCv) => {
    setM(n);
    void save('cv-master', n, MASTER_ID);
  };
  return { m, update, replace };
}

type Upd = (fn: (m: MasterCv) => void) => void;

function Field({ label, value, onInput, area }: { label: string; value: string; onInput: (v: string) => void; area?: boolean }) {
  return <label>{label}{area ? <textarea rows={3} value={value} onInput={(e) => onInput(val(e))} /> : <input value={value} onInput={(e) => onInput(val(e))} />}</label>;
}

function Arrows({ i, n, onMove }: { i: number; n: number; onMove: (dir: -1 | 1) => void }) {
  return (
    <>
      <button class="ghost" disabled={i === 0} onClick={() => onMove(-1)} aria-label="Nach oben">↑</button>
      <button class="ghost" disabled={i === n - 1} onClick={() => onMove(1)} aria-label="Nach unten">↓</button>
    </>
  );
}

function Bullets({ items, onChange }: { items: Bullet[]; onChange: (b: Bullet[]) => void }) {
  return (
    <div>
      {items.map((b, i) => (
        <div class="row" key={b.id}>
          <textarea rows={2} value={b.text} style="flex:1" onInput={(e) => onChange(items.map((x, j) => (j === i ? { ...x, text: val(e) } : x)))} />
          <Arrows i={i} n={items.length} onMove={(d) => onChange(move(items, i, d))} />
          <button class="ghost" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Punkt löschen">✕</button>
        </div>
      ))}
      <button class="ghost" onClick={() => onChange([...items, { id: uid(), text: '' }])}>+ Stichpunkt</button>
    </div>
  );
}

function MasterEditor({ m, update, replace }: { m: MasterCv; update: Upd; replace: (m: MasterCv) => void }) {
  const [msg, setMsg] = useState('');
  const [ai, setAi] = useState<AiConfig | undefined>();
  const [jobs, setJobs] = useState<RadarJob[] | null | undefined>(undefined); // undefined = lädt, null = nicht verfügbar
  useEffect(() => {
    (async () => {
      setAi(await loadAiConfig());
      const c = await loadConfig();
      const inbox = c ? await loadInbox(c).catch(() => null) : null;
      setJobs(inbox?.jobs ?? null);
    })();
  }, []);
  const keywords = useMemo(() => (jobs ? jobKeywords(jobs) : []), [jobs]);
  const importFromRepo = async () => {
    try {
      const c = await loadConfig();
      if (!c) return setMsg('Sync nicht eingerichtet.');
      const f = await getFile(c, IMPORT_PATH);
      if (!f) return setMsg(`Keine Datei ${IMPORT_PATH} im Daten-Repo gefunden.`);
      const raw = JSON.parse(f.text) as MasterCv & { variants?: CvVariant[]; letterTemplate?: LetterTemplate };
      const { variants: vs, letterTemplate, ...rest } = raw;
      const n = { ...emptyMaster(), ...rest } as MasterCv;
      if (!n.name) throw new Error('Datei ungültig');
      replace(n);
      if (vs?.length) {
        const existing = await list<CvVariant>('cv-variant');
        for (const v of vs) {
          const old = existing.find((x) => x.name === v.name);
          await save<CvVariant>('cv-variant', { name: v.name, headline: v.headline, summaryId: v.summaryId, hidden: v.hidden ?? {} }, old?.id);
        }
      }
      if (letterTemplate) await save('letter-template', letterTemplate, 'letter-template');
      setMsg('Importiert und verschlüsselt gespeichert. Die Klartext-Datei im Repo kannst du jetzt löschen (Button unten).');
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };
  const deleteImport = async () => {
    try {
      const c = await loadConfig();
      if (!c) return;
      const f = await getFile(c, IMPORT_PATH);
      if (!f) return setMsg('Datei ist schon weg.');
      await deleteFile(c, IMPORT_PATH, f.sha);
      setMsg('Klartext-Datei im Repo gelöscht (bleibt in der Git-Historie sichtbar, solange du sie nicht bereinigst).');
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };
  return (
    <div>
      <MasterWizard m={m} update={update} ai={ai} jobs={jobs} />
      <div class="card">
        <h2>Import</h2>
        <p class="muted">Einmalig: Lebenslauf aus <code>{IMPORT_PATH}</code> im privaten Daten-Repo laden.</p>
        <div class="row"><button onClick={importFromRepo}>Aus Daten-Repo importieren</button><button class="ghost" onClick={deleteImport}>Importdatei im Repo löschen</button></div>
        {msg && <p role="status" class={msg.startsWith('Fehler') ? 'error' : 'muted'}>{msg}</p>}
      </div>

      <div class="card">
        <h2>Kopf</h2>
        <Field label="Name" value={m.name} onInput={(v) => update((x) => (x.name = v))} />
        <Field label="Standard-Titelzeile" value={m.headline} onInput={(v) => update((x) => (x.headline = v))} />
        <div class="row">
          <Field label="E-Mail" value={m.email} onInput={(v) => update((x) => (x.email = v))} />
          <Field label="Telefon" value={m.phone} onInput={(v) => update((x) => (x.phone = v))} />
          <Field label="Ort" value={m.city} onInput={(v) => update((x) => (x.city = v))} />
        </div>
        <Field label="Links (z. B. LinkedIn)" value={m.links} onInput={(v) => update((x) => (x.links = v))} />
      </div>

      <div class="card">
        <h2>Kurzprofile (je Zielrolle eins)</h2>
        {m.summaries.map((s, i) => (
          <div class="card">
            <Field label="Bezeichnung" value={s.label} onInput={(v) => update((x) => (x.summaries[i].label = v))} />
            <Field label="Text (2–3 Sätze)" area value={s.text} onInput={(v) => update((x) => (x.summaries[i].text = v))} />
            <AskClaude ai={ai} kind="Kurzprofil" label={s.label} text={s.text} keywords={keywords} onAccept={(t) => update((x) => (x.summaries[i].text = t))} />
            <button class="ghost" onClick={() => update((x) => x.summaries.splice(i, 1))}>Löschen</button>
          </div>
        ))}
        <button class="ghost" onClick={() => update((x) => x.summaries.push({ id: uid(), label: '', text: '' }))}>+ Kurzprofil</button>
      </div>

      <div class="card">
        <h2>Berufserfahrung</h2>
        {m.experience.map((e, i) => (
          <div class="card" key={e.id}>
            <Field label="Position" value={e.title} onInput={(v) => update((x) => (x.experience[i].title = v))} />
            <div class="row">
              <Field label="Firma" value={e.company} onInput={(v) => update((x) => (x.experience[i].company = v))} />
              <Field label="Ort" value={e.place} onInput={(v) => update((x) => (x.experience[i].place = v))} />
              <Field label="Von (MM/JJJJ)" value={e.from} onInput={(v) => update((x) => (x.experience[i].from = v))} />
              <Field label="Bis" value={e.to} onInput={(v) => update((x) => (x.experience[i].to = v))} />
            </div>
            <Bullets items={e.bullets} onChange={(b) => update((x) => (x.experience[i].bullets = b))} />
            <AskClaude ai={ai} kind="Stichpunkte einer Station" label={e.title} text={bulletsText(e.bullets)} keywords={keywords} onAccept={(t) => update((x) => (x.experience[i].bullets = linesToBullets(t, x.experience[i].bullets)))} />
            <div class="row">
              <Arrows i={i} n={m.experience.length} onMove={(d) => update((x) => (x.experience = move(x.experience, i, d)))} />
              <button class="ghost" onClick={() => update((x) => x.experience.splice(i, 1))}>Station löschen</button>
            </div>
          </div>
        ))}
        <button class="ghost" onClick={() => update((x) => x.experience.push({ id: uid(), title: '', company: '', place: '', from: '', to: '', bullets: [] }))}>+ Station</button>
      </div>

      <div class="card">
        <h2>Projekte</h2>
        {m.projects.map((p, i) => (
          <div class="card" key={p.id}>
            <Field label="Titel" value={p.title} onInput={(v) => update((x) => (x.projects[i].title = v))} />
            <div class="row">
              <Field label="Rolle" value={p.role} onInput={(v) => update((x) => (x.projects[i].role = v))} />
              <Field label="Kontext" value={p.context} onInput={(v) => update((x) => (x.projects[i].context = v))} />
              <Field label="Zeitraum" value={p.period} onInput={(v) => update((x) => (x.projects[i].period = v))} />
            </div>
            <Bullets items={p.bullets} onChange={(b) => update((x) => (x.projects[i].bullets = b))} />
            <AskClaude ai={ai} kind="Stichpunkte eines Projekts" label={`${p.title} (${p.role})`} text={bulletsText(p.bullets)} keywords={keywords} onAccept={(t) => update((x) => (x.projects[i].bullets = linesToBullets(t, x.projects[i].bullets)))} />
            <div class="row">
              <Arrows i={i} n={m.projects.length} onMove={(d) => update((x) => (x.projects = move(x.projects, i, d)))} />
              <button class="ghost" onClick={() => update((x) => x.projects.splice(i, 1))}>Projekt löschen</button>
            </div>
          </div>
        ))}
        <button class="ghost" onClick={() => update((x) => x.projects.push({ id: uid(), title: '', role: '', context: '', period: '', bullets: [] }))}>+ Projekt</button>
      </div>

      <div class="card">
        <h2>Ausbildung</h2>
        {m.education.map((e, i) => (
          <div class="card">
            <div class="row">
              <Field label="Abschluss" value={e.degree} onInput={(v) => update((x) => (x.education[i].degree = v))} />
              <Field label="Hochschule/Schule" value={e.school} onInput={(v) => update((x) => (x.education[i].school = v))} />
              <Field label="Ort" value={e.place} onInput={(v) => update((x) => (x.education[i].place = v))} />
              <Field label="Von" value={e.from} onInput={(v) => update((x) => (x.education[i].from = v))} />
              <Field label="Bis" value={e.to} onInput={(v) => update((x) => (x.education[i].to = v))} />
            </div>
            <Field label="Detail (z. B. Abschlussarbeit)" value={e.detail} onInput={(v) => update((x) => (x.education[i].detail = v))} />
            <button class="ghost" onClick={() => update((x) => x.education.splice(i, 1))}>Löschen</button>
          </div>
        ))}
        <button class="ghost" onClick={() => update((x) => x.education.push({ id: uid(), degree: '', school: '', place: '', from: '', to: '', detail: '' }))}>+ Ausbildung</button>
      </div>

      <div class="card">
        <h2>Kenntnisse, Zertifikate, Sprachen</h2>
        {m.skills.map((s, i) => (
          <div class="row"><input placeholder="Gruppe" value={s.group} onInput={(e) => update((x) => (x.skills[i].group = val(e)))} /><input placeholder="Einträge (Komma)" style="flex:3" value={s.items} onInput={(e) => update((x) => (x.skills[i].items = val(e)))} /><Arrows i={i} n={m.skills.length} onMove={(d) => update((x) => (x.skills = move(x.skills, i, d)))} /><button class="ghost" onClick={() => update((x) => x.skills.splice(i, 1))}>✕</button></div>
        ))}
        <button class="ghost" onClick={() => update((x) => x.skills.push({ id: uid(), group: '', items: '' }))}>+ Kenntnisgruppe</button>
        <AskClaude ai={ai} kind="Kenntnisse" label="alle Gruppen" text={skillsText(m.skills)} keywords={keywords} onAccept={(t) => update((x) => (x.skills = linesToSkills(t, x.skills)))} />
        {m.certs.map((s, i) => (
          <div class="row"><input placeholder="Zertifikat (nur Erreichtes!)" value={s.text} onInput={(e) => update((x) => (x.certs[i].text = val(e)))} /><button class="ghost" onClick={() => update((x) => x.certs.splice(i, 1))}>✕</button></div>
        ))}
        <button class="ghost" onClick={() => update((x) => x.certs.push({ id: uid(), text: '' }))}>+ Zertifikat</button>
        {m.languages.map((s, i) => (
          <div class="row"><input placeholder="Sprache: Niveau" value={s.text} onInput={(e) => update((x) => (x.languages[i].text = val(e)))} /><button class="ghost" onClick={() => update((x) => x.languages.splice(i, 1))}>✕</button></div>
        ))}
        <button class="ghost" onClick={() => update((x) => x.languages.push({ id: uid(), text: '' }))}>+ Sprache</button>
      </div>
    </div>
  );
}

export function Sheet({ m, v }: { m: MasterCv; v: CvVariant }) {
  const on = (id: string) => !v.hidden[id];
  const sum = m.summaries.find((s) => s.id === v.summaryId) ?? m.summaries[0];
  const per = (a: string, b: string) => [a, b].filter(Boolean).join(' – ');
  return (
    <article class="cv-sheet">
      <h1>{m.name}</h1>
      <p class="cv-head">{v.headline || m.headline}</p>
      <p class="cv-contact">{[m.email, m.phone, m.city, m.links].filter(Boolean).join(' | ')}</p>
      {sum?.text && <><h2>Kurzprofil</h2><p>{sum.text}</p></>}
      {m.skills.some((s) => on(s.id)) && <><h2>Kenntnisse</h2>{m.skills.filter((s) => on(s.id)).map((s) => <p><b>{s.group}:</b> {s.items}</p>)}</>}
      {m.experience.some((e) => on(e.id)) && <h2>Berufserfahrung</h2>}
      {m.experience.filter((e) => on(e.id)).map((e) => (
        <section><p class="cv-role"><b>{e.title}</b> | {[e.company, e.place].filter(Boolean).join(', ')} | {per(e.from, e.to)}</p><ul>{e.bullets.filter((b) => on(b.id)).map((b) => <li>{b.text}</li>)}</ul></section>
      ))}
      {m.projects.some((p) => on(p.id)) && <h2>Ausgewählte Projekte</h2>}
      {m.projects.filter((p) => on(p.id)).map((p) => (
        <section><p class="cv-role"><b>{p.title}</b> | {[p.role, p.context].filter(Boolean).join(' | ')} | {p.period}</p><ul>{p.bullets.filter((b) => on(b.id)).map((b) => <li>{b.text}</li>)}</ul></section>
      ))}
      {m.education.some((e) => on(e.id)) && <h2>Ausbildung</h2>}
      {m.education.filter((e) => on(e.id)).map((e) => <p><b>{e.degree}</b> | {[e.school, e.place].filter(Boolean).join(', ')} | {per(e.from, e.to)}{e.detail && <> | {e.detail}</>}</p>)}
      {m.certs.some((c) => on(c.id)) && <><h2>Zertifikate &amp; Weiterbildung</h2>{m.certs.filter((c) => on(c.id)).map((c) => <p>{c.text}</p>)}</>}
      {m.languages.some((c) => on(c.id)) && <><h2>Sprachen</h2><p>{m.languages.filter((c) => on(c.id)).map((c) => c.text).join(' | ')}</p></>}
    </article>
  );
}

/** Karte „Für diese Stelle“: eigene Variante pro Stelle, auf Wunsch mit Zuschnitt-Vorschlag von Claude (nur Auswahl, kein neuer Text). */
function ForJob({ m, job, variants, own, onSelect }: { m: MasterCv; job: Job & { id: string }; variants: (CvVariant & { id: string })[]; own?: CvVariant & { id: string }; onSelect: (id: string) => void }) {
  const [ai, setAi] = useState<AiConfig | undefined>();
  const [s, setS] = useState<Tailoring | null>(null);
  const [skip, setSkip] = useState<Record<string, boolean>>({}); // abgewählte Ausblend-Vorschläge
  const [baseId, setBaseId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => void loadAiConfig().then(setAi), []);
  const text = job.description?.trim() ?? '';
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      setS(await tailorVariant(ai!, m, variants.filter((v) => !v.jobId), { title: job.title, company: job.company, description: text }));
      setSkip({});
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const store = async (v: CvVariant) => onSelect(await save<CvVariant>('cv-variant', v, own?.id));
  const accept = () => {
    if (!s) return;
    void store(jobVariant(m, variants.find((v) => v.id === s.baseVariantId), job, { summaryId: s.summaryId, headline: s.headline, hide: s.hide.filter((h) => !skip[h.id]).map((h) => h.id) }));
    setS(null);
  };
  const label = new Map<string, string>([
    ...m.experience.flatMap((e) => e.bullets.map((b) => [b.id, b.text] as [string, string])),
    ...m.projects.flatMap((p) => [[p.id, `Projekt: ${p.title}`] as [string, string], ...p.bullets.map((b) => [b.id, b.text] as [string, string])]),
    ...m.skills.map((k) => [k.id, `Kenntnisse: ${k.group}`] as [string, string]),
  ]);
  return (
    <div class="card no-print">
      <h2>Für diese Stelle: {job.company} – {job.title}</h2>
      {own ? <p>✓ Eigene Variante „{own.name}“ ist ausgewählt – Prüfung und PDF unten beziehen sich darauf.</p> : <p class="muted">Noch keine Variante für diese Stelle.</p>}
      {!text && <p class="muted">Ohne Anzeigentext kein KI-Vorschlag – Text im Tracker bei der Stelle einfügen.</p>}
      <div class="row">
        <button disabled={busy || !ai?.key || !text} title={ai?.key ? '' : 'Zuerst KI-Key unter Einstellungen → KI (Anthropic) eintragen.'} onClick={go}>{busy ? 'Claude schneidet zu …' : own ? 'Claude: neu vorschlagen' : 'Claude: Zuschnitt vorschlagen'}</button>
        {!own && variants.length > 0 && (
          <>
            <select value={baseId} onChange={(e) => setBaseId(val(e))}>{variants.filter((v) => !v.jobId).map((v) => <option value={v.id}>{v.name}</option>)}</select>
            <button class="ghost" onClick={() => void store(jobVariant(m, variants.find((v) => v.id === baseId) ?? variants.find((v) => !v.jobId), job))}>Ohne KI: Variante kopieren</button>
          </>
        )}
      </div>
      {err && <p class="error">{err}</p>}
      {s && (
        <div class="arow">
          {s.note && <p>{s.note}</p>}
          <p><b>Basis:</b> {variants.find((v) => v.id === s.baseVariantId)?.name ?? '–'} · <b>Kurzprofil:</b> {m.summaries.find((x) => x.id === s.summaryId)?.label ?? '–'}</p>
          {s.warning && <div class="error">⚠ {s.warning}</div>}
          <label>Titelzeile<input value={s.headline} onInput={(e) => setS({ ...s, headline: val(e) })} /></label>
          {s.hide.length > 0 && (
            <div>
              <b>Ausblenden ({s.hide.filter((h) => !skip[h.id]).length} von {s.hide.length}):</b>
              {s.hide.map((h) => (
                <div>
                  <label class="inline"><input type="checkbox" checked={!skip[h.id]} onChange={() => setSkip({ ...skip, [h.id]: !skip[h.id] })} /> {(label.get(h.id) ?? h.id).slice(0, 90)}</label>
                  <span class="muted"> – {h.reason}</span>
                </div>
              ))}
            </div>
          )}
          {s.keywords.length > 0 && (
            <div>
              <b>Anforderungen der Anzeige:</b>
              <ul>{s.keywords.map((k) => <li class={k.supported ? '' : 'muted'}>{k.supported ? '✓' : '✗'} {k.term} – {k.where}</li>)}</ul>
              <p class="muted">✗ = im Master nicht belegt: nicht aufnehmen – außer du kannst es wirklich, dann im Master ergänzen.</p>
            </div>
          )}
          <div class="row">
            <button onClick={accept}>{own ? 'Übernehmen (Variante dieser Stelle ersetzen)' : 'Übernehmen (Variante anlegen)'}</button>
            <button class="ghost" onClick={() => setS(null)}>Verwerfen</button>
          </div>
        </div>
      )}
    </div>
  );
}

const VERDICT: Record<KeywordAssessment['verdict'], string> = { drin: '≈ sinngemäß drin', ergänzen: '+ belegbar', frage: '? Frage an dich', nicht: '✗ nicht belegt' };

/** Prüfung: fehlende Begriffe von Claude bewerten lassen; ausgewählte Vorschläge gehen in den Master. */
function KeywordCheck({ m, update, terms, jobText }: { m: MasterCv; update: Upd; terms: string[]; jobText: string }) {
  const [ai, setAi] = useState<AiConfig | undefined>();
  const [items, setItems] = useState<KeywordAssessment[] | null>(null);
  const [pick, setPick] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => void loadAiConfig().then(setAi), []);
  const go = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await assessKeywords(ai!, m, terms, jobText);
      setItems(r);
      setPick(Object.fromEntries(r.map((k, i) => [i, k.change !== 'none' && k.verdict !== 'frage'])));
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const chosen = (items ?? []).filter((k, i) => pick[i] && k.change !== 'none');
  const apply = () => {
    update((x) => chosen.forEach((k) => applyKeyword(x, { change: k.change as 'skill' | 'bullet', targetId: k.targetId, text: k.text })));
    setItems(null);
    setMsg(`${chosen.length} Vorschläge in den Master übernommen – die Prüfung ist aktualisiert.`);
  };
  const bullet = (id: string) => [...m.experience, ...m.projects].flatMap((x) => x.bullets).find((b) => b.id === id)?.text ?? '';
  const group = (id: string) => m.skills.find((s) => s.id === id)?.group ?? '';
  return (
    <div>
      <div class="row">
        <button class="ghost" disabled={busy || !ai?.key} title={ai?.key ? '' : 'Zuerst KI-Key unter Einstellungen → KI (Anthropic) eintragen.'} onClick={go}>{busy ? 'Claude bewertet …' : 'Claude: Begriffe bewerten'}</button>
        {msg && <span class={msg.startsWith('Fehler') ? 'error' : 'muted'}>{msg}</span>}
      </div>
      {items && (
        <div>
          {items.map((k, i) => (
            <div class="arow">
              <div><b>{k.term}</b> · {VERDICT[k.verdict]}</div>
              {k.reason && <div class="muted">{k.reason}</div>}
              {k.question && <div>{k.question} <span class="muted">(Haken = ja)</span></div>}
              {k.change === 'skill' && <label class="inline"><input type="checkbox" checked={!!pick[i]} onChange={() => setPick({ ...pick, [i]: !pick[i] })} /> Kenntnisse „{group(k.targetId)}“ ergänzen um: {k.text}</label>}
              {k.change === 'bullet' && (
                <div>
                  <div class="muted">Vorher: {bullet(k.targetId)}</div>
                  {k.warning && <div class="error">⚠ {k.warning}</div>}
                  <label class="inline"><input type="checkbox" checked={!!pick[i]} onChange={() => setPick({ ...pick, [i]: !pick[i] })} /> Nachher: {k.text}</label>
                </div>
              )}
            </div>
          ))}
          <div class="row">
            <button disabled={!chosen.length} onClick={apply}>Ausgewählte übernehmen ({chosen.length})</button>
            <button class="ghost" onClick={() => setItems(null)}>Verwerfen</button>
          </div>
        </div>
      )}
    </div>
  );
}

const ICON: Record<ReqStatus, string> = { erfüllt: '✓', teilweise: '◐', fehlt: '✗' };

/** Abschlussbewertung: Claude bewertet jede Anforderung mit wörtlichem Zitat, die App rechnet die Punktzahl; Ergebnis an der Stelle im Tracker. */
function ScreenCheck({ m, v, job, jobText, keywordPct }: { m: MasterCv; v: CvVariant; job?: Job & { id: string }; jobText: string; keywordPct?: number }) {
  const [ai, setAi] = useState<AiConfig | undefined>();
  const [r, setR] = useState<ScreenResult | undefined>(job?.screen);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => void loadAiConfig().then(setAi), []);
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      const cvText = cvToText({ ...m, name: '', email: '', phone: '', links: '' }, v); // ohne Name und Kontaktdaten
      const res: ScreenResult = { ...(await screenCv(ai!, cvText, { title: job?.title ?? '', company: job?.company ?? '', description: jobText })), at: new Date().toISOString().slice(0, 10), variant: v.name, keywordPct };
      setR(res);
      if (job) await save<Job>('job', { ...job, screen: res }, job.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const muss = r?.requirements.filter((q) => q.kind === 'muss') ?? [];
  const kann = r?.requirements.filter((q) => q.kind === 'kann') ?? [];
  return (
    <div>
      <div class="row">
        <button disabled={busy || !ai?.key || !jobText.trim()} title={ai?.key ? '' : 'Zuerst KI-Key unter Einstellungen → KI (Anthropic) eintragen.'} onClick={go}>{busy ? 'Claude bewertet …' : r ? 'Neu bewerten (wie ein Recruiter)' : 'Claude: Bewertung wie ein Recruiter'}</button>
        {err && <span class="error">{err}</span>}
      </div>
      {r && (
        <div class="ai">
          <p><b>Passung {r.score}/100 – {r.verdict}</b> · <b>Grad {r.grade}</b> <span class="muted">(Logik wie Workday HiredScore)</span>{r.keywordPct !== undefined && <> · Wortabgleich {r.keywordPct} %</>} · Muss erfüllt {muss.filter((q) => q.status === 'erfüllt').length}/{muss.length}</p>
          {r.titleFit && <p>Titel-/Rollenpassung: <b>{r.titleFit.level}</b> <span class="muted">– {r.titleFit.note}</span></p>}
          {r.knockouts.length > 0 && <p class="error">⚠ Ausschlusskriterium fehlt: {r.knockouts.join(', ')}</p>}
          <ul>
            {[...muss, ...kann].map((q) => (
              <li>
                {ICON[q.status]} <b>{q.text}</b> <span class="muted">({q.kind}{q.knockout ? ', Ausschluss' : ''})</span>
                {q.evidence && <div class="muted">„{q.evidence}“</div>}
                {q.note && <div class="muted">{q.note}</div>}
              </li>
            ))}
          </ul>
          {r.strengths.length > 0 && <p><b>Stärken:</b> {r.strengths.join(' · ')}</p>}
          {r.gaps.length > 0 && <p><b>Lücken/Risiken:</b> {r.gaps.join(' · ')}</p>}
          {r.advice && <p><b>Empfehlung:</b> {r.advice}</p>}
          <p class="muted">Variante „{r.variant}“, {r.at}. Passung: erfüllt 1, teilweise ½, fehlt 0; Muss zählt doppelt; fehlendes Ausschlusskriterium → unter 40. Grad: A = alle Muss + über die Hälfte der Kann + Passung ab 70, B = alle Muss, C = über die Hälfte der Muss, D = sonst. Ältere Erfahrung (über 3 Jahre) und zu wenige Jahre zählen nur „teilweise“. Das ist die Passung, keine Erfolgsquote – Ausschluss-Pflichtfragen im Bewerbungsformular wahrheitsgemäß beantworten.</p>
        </div>
      )}
    </div>
  );
}

function VariantEditor({ m, update, jobId }: { m: MasterCv; update: Upd; jobId?: string }) {
  const variants = useDocs<CvVariant>('cv-variant');
  const jobs = useDocs<Job>('job');
  const [sel, setSel] = useState<string>('');
  const [jobText, setJobText] = useState('');
  const [pick, setPick] = useState('');
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;
  const own = jobId ? variants.find((v) => v.jobId === jobId) : undefined;
  useEffect(() => {
    if (own && !sel) setSel(own.id);
  }, [own?.id]);
  useEffect(() => {
    if (job) (setPick(job.id), setJobText(job.description ?? ''));
  }, [job?.id]);
  const cur = variants.find((x) => x.id === sel) ?? variants[0];
  const forJob = job && <ForJob m={m} job={job} variants={variants} own={own} onSelect={setSel} />;

  const create = async () => {
    const name = prompt('Name der Variante (z. B. „Testmanagement“)', '');
    if (!name) return;
    const id = await save<CvVariant>('cv-variant', { name, headline: m.headline, summaryId: m.summaries[0]?.id ?? '', hidden: {} });
    setSel(id);
  };
  const patch = (p: Partial<CvVariant>) => cur && save<CvVariant>('cv-variant', { ...cur, ...p }, cur.id);
  const toggle = (id: string) => patch({ hidden: { ...cur!.hidden, [id]: !cur!.hidden[id] } });

  const text = useMemo(() => (cur ? cvToText(m, cur) : ''), [m, cur]);
  const res = useMemo(() => checkCv(text, jobText), [text, jobText]);

  const print = () => {
    const t = document.title;
    document.title = fileBase(m);
    window.print();
    document.title = t;
  };

  if (!variants.length || !cur)
    return <div>{forJob}<div class="card"><p class="muted">Noch keine Variante. Eine Variante wählt aus dem Master aus, was für eine Rolle/Anzeige passt.</p><button onClick={create}>+ Erste Variante</button></div></div>;

  const Check = ({ id, label }: { id: string; label: string }) => (
    <label class="inline"><input type="checkbox" checked={!cur.hidden[id]} onChange={() => toggle(id)} /> {label}</label>
  );

  return (
    <div>
      {forJob}
      <div class="card no-print">
        <div class="row">
          <select value={cur.id} onChange={(e) => setSel(val(e))}>{variants.map((v) => <option value={v.id}>{v.name}</option>)}</select>
          <button class="ghost" onClick={create}>+ Neu</button>
          <button class="ghost" onClick={() => confirm('Variante löschen?') && remove(cur.id)}>Löschen</button>
        </div>
        <Field label="Titelzeile dieser Variante" value={cur.headline} onInput={(v) => patch({ headline: v })} />
        <label>Kurzprofil<select value={cur.summaryId} onChange={(e) => patch({ summaryId: val(e) })}>{m.summaries.map((s) => <option value={s.id}>{s.label || s.text.slice(0, 40)}</option>)}</select></label>
        <details><summary>Bausteine ein-/ausblenden</summary>
          {m.skills.map((s) => <div><Check id={s.id} label={`Kenntnisse: ${s.group}`} /></div>)}
          {m.experience.map((e) => (<div><Check id={e.id} label={`${e.title} – ${e.company}`} />{e.bullets.map((b) => <div style="margin-left:22px"><Check id={b.id} label={b.text.slice(0, 70)} /></div>)}</div>))}
          {m.projects.map((p) => (<div><Check id={p.id} label={`Projekt: ${p.title}`} />{p.bullets.map((b) => <div style="margin-left:22px"><Check id={b.id} label={b.text.slice(0, 70)} /></div>)}</div>))}
          {m.education.map((e) => <div><Check id={e.id} label={e.degree} /></div>)}
          {m.certs.map((c) => <div><Check id={c.id} label={c.text} /></div>)}
          {m.languages.map((c) => <div><Check id={c.id} label={c.text} /></div>)}
        </details>
      </div>

      <div class="card no-print">
        <h2>Prüfung</h2>
        <label>Anzeige (aus Bewerbungen wählen oder Text einfügen)
          <select value={pick} onChange={(e) => (setPick(val(e)), setJobText(jobs.find((j) => j.id === val(e))?.description ?? ''))}><option value="">–</option>{jobs.filter((j) => j.description).map((j) => <option value={j.id}>{j.company}: {j.title}</option>)}</select>
        </label>
        <textarea rows={3} placeholder="Anzeigentext einfügen…" value={jobText} onInput={(e) => setJobText(val(e))} />
        <ul>{res.findings.map((f) => <li class={f.severity === 'warn' ? 'error' : 'muted'}>{f.severity === 'ok' ? '✓' : f.severity === 'warn' ? '⚠' : 'ℹ'} {f.text}</li>)}</ul>
        {res.missing.length > 0 && <p><b>In der Anzeige, aber nicht im Lebenslauf:</b> {res.missing.join(', ')}<br /><span class="muted">Nur ergänzen, wenn du es wirklich kannst.</span></p>}
        {res.missing.length > 0 && <KeywordCheck key={res.missing.join('|')} m={m} update={update} terms={res.missing} jobText={jobText} />}
        <ScreenCheck key={`${pick}|${cur.id}`} m={m} v={cur} job={jobs.find((j) => j.id === pick)} jobText={jobText} keywordPct={res.present.length + res.missing.length ? Math.round((100 * res.present.length) / (res.present.length + res.missing.length)) : undefined} />
        {res.present.length > 0 && <p><b>Passt:</b> {res.present.join(', ')}</p>}
        <div class="row"><button onClick={print}>Als PDF drucken/speichern</button></div>
        {job && <MarkSent job={job} />}
        <p class="muted">Im Druckdialog „Als PDF speichern“ wählen, A4, Ränder Standard, Kopf-/Fußzeilen aus. Das PDF enthält echten Text (ATS-tauglich).</p>
      </div>

      <Sheet m={m} v={cur} />
    </div>
  );
}

export function Cv() {
  const { m, update, replace } = useMaster();
  const [tab, setTab] = useState<'variant' | 'master' | 'letter' | 'mappe'>('variant');
  if (!m) return null;
  return (
    <section>
      <h1 class="no-print">Lebenslauf</h1>
      <div class="row no-print" style="margin-bottom:12px">
        <button class={tab === 'variant' ? '' : 'ghost'} onClick={() => setTab('variant')}>Varianten & Vorschau</button>
        <button class={tab === 'master' ? '' : 'ghost'} onClick={() => setTab('master')}>Master bearbeiten</button>
        <button class={tab === 'letter' ? '' : 'ghost'} onClick={() => setTab('letter')}>Anschreiben</button>
        <button class={tab === 'mappe' ? '' : 'ghost'} onClick={() => setTab('mappe')}>Mappe</button>
        <a href="#/analyse" class="btnlink">📊 Analyse Anzeigen ↔ Lebenslauf</a>
      </div>
      {tab === 'master' && <MasterEditor m={m} update={update} replace={replace} />}
      {tab === 'variant' && <VariantEditor m={m} update={update} jobId={routeParams().job} />}
      {tab === 'letter' && <Letters m={m} jobId={routeParams().job} />}
      {tab === 'mappe' && <Mappe m={m} />}
    </section>
  );
}
