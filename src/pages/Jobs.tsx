import { useState } from 'preact/hooks';
import { loadAiConfig, rateJob } from '../ai';
import { useDocs } from '../hooks';
import { DEFAULT_MODEL, profileSummary } from '../radar/ai';
import { loadRadarConfig } from '../radar/client';
import { loadConfig } from '../sync';
import { remove, save } from '../store';
import { isoDay, STATUS, toIcs, withStatus, type Job, type Status } from '../tracker';

export { STATUS };
export type { Job };

const val = (e: Event) => (e.target as HTMLInputElement).value;

/** KI-Bewertung einer Stelle mit Profil und Modell aus der Radar-Config (gleicher Maßstab wie die Inbox). */
function Rating({ j, patch }: { j: Job; patch: (p: Partial<Job>) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      const ai = await loadAiConfig();
      if (!ai?.key) throw new Error('Zuerst KI-Key unter Einstellungen → KI (Anthropic) eintragen.');
      const c = await loadConfig();
      if (!c) throw new Error('Sync nicht eingerichtet – das Profil kommt aus der Radar-Config im Daten-Repo.');
      const { cfg } = await loadRadarConfig(c);
      patch({ ai: await rateJob(ai, cfg.ai.model ?? DEFAULT_MODEL, profileSummary(cfg), { title: j.title, company: j.company, location: j.location ?? '', description: j.description ?? '' }) });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const a = j.ai;
  return (
    <div>
      {a && (
        <div class="ai">
          <b>KI {a.fit}</b> · {a.recommendation} – {a.summary}
          {a.matches.length > 0 && <div class="muted">Passt: {a.matches.join(', ')}</div>}
          {a.missing.length > 0 && <div class="muted">Fehlt: {a.missing.join(', ')}</div>}
          {a.flags.length > 0 && <div class="error">⚠ {a.flags.join(' · ')}</div>}
        </div>
      )}
      <div class="row">
        <button class={a ? 'ghost' : ''} disabled={busy || !j.description?.trim()} title={j.description?.trim() ? '' : 'Zuerst den Anzeigentext einfügen'} onClick={go}>{busy ? 'Claude bewertet …' : a ? 'Neu bewerten' : 'KI-Bewertung'}</button>
        {!j.description?.trim() && <span class="muted">Anzeigentext einfügen, dann bewerten.</span>}
        {err && <span class="error">{err}</span>}
      </div>
    </div>
  );
}

function JobCard({ j }: { j: Job & { id: string } }) {
  const [open, setOpen] = useState(false);
  const patch = (p: Partial<Job>) => save<Job>('job', { ...j, ...p }, j.id);
  return (
    <li class="card col">
      <div class="row between">
        <div>
          <b>{j.title}</b> · {j.company}
          {j.url && <> · <a href={j.url} target="_blank" rel="noopener noreferrer">Anzeige</a></>}
          {j.ai && <> <span class={j.ai.fit >= 70 ? 'badge hi' : 'badge'} title={j.ai.summary}>KI {j.ai.fit}</span></>}
          {j.screen && <> <span class={j.screen.score >= 70 ? 'badge hi' : 'badge'} title={`${j.screen.verdict} – Variante „${j.screen.variant ?? ''}“`}>CV {j.screen.score}{j.screen.grade ? ` · ${j.screen.grade}` : ''}</span></>}
        </div>
        <button class="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '▲' : '▼'}</button>
      </div>
      <div class="row">
        <select value={j.status} onChange={(e) => save<Job>('job', withStatus(j, val(e) as Status), j.id)}>
          {STATUS.map((s) => <option>{s}</option>)}
        </select>
        {j.appliedAt && <span class="muted">beworben {j.appliedAt}</span>}
        {j.followUpAt && <span class="muted">· nachfassen {j.followUpAt}</span>}
        {j.interviewAt && <span class="muted">· Interview {j.interviewAt.replace('T', ' ')}</span>}
        <button class="ghost" onClick={() => (location.hash = `#/cv?job=${j.id}`)}>📄 Unterlagen vorbereiten</button>
      </div>
      {open && (
        <div>
          <div class="row">
            <label>Beworben am<input type="date" value={j.appliedAt ?? ''} onInput={(e) => patch({ appliedAt: val(e) || undefined })} /></label>
            <label>Nachfassen am<input type="date" value={j.followUpAt ?? ''} onInput={(e) => patch({ followUpAt: val(e) || undefined })} /></label>
            <label>Interview<input type="datetime-local" value={j.interviewAt ?? ''} onInput={(e) => patch({ interviewAt: val(e) || undefined })} /></label>
          </div>
          <div class="row">
            <label>Ansprechperson („Frau …“)<input value={j.contact ?? ''} onInput={(e) => patch({ contact: val(e) })} /></label>
            <label>E-Mail<input type="email" value={j.contactEmail ?? ''} onInput={(e) => patch({ contactEmail: val(e) })} /></label>
            <label>Gehalt (Spanne/Wunsch)<input value={j.salary ?? ''} onInput={(e) => patch({ salary: val(e) })} /></label>
          </div>
          <label>Ort<input value={j.location ?? ''} onInput={(e) => patch({ location: val(e) })} /></label>
          <label>Anzeigentext (für die KI-Bewertung)<textarea rows={4} value={j.description ?? ''} onInput={(e) => patch({ description: val(e) })} /></label>
          <Rating j={j} patch={patch} />
          <label>Notizen<textarea rows={3} value={j.notes ?? ''} onInput={(e) => patch({ notes: val(e) })} /></label>
          {j.history?.length ? <details><summary class="muted">Verlauf ({j.history.length})</summary><ul>{j.history.map((h) => <li class="muted">{h.at}: {h.text}</li>)}</ul></details> : null}
          <button class="ghost" onClick={() => confirm('Eintrag löschen?') && remove(j.id)}>🗑 Löschen</button>
        </div>
      )}
    </li>
  );
}

export function Jobs() {
  const jobs = useDocs<Job>('job');
  const [f, setF] = useState({ title: '', company: '', url: '', location: '', description: '' });
  const [filter, setFilter] = useState<'aktiv' | 'alle'>('aktiv');
  const add = async (e: Event) => {
    e.preventDefault();
    await save<Job>('job', { ...f, status: 'Inbox', history: [{ at: isoDay(), text: 'Angelegt' }] });
    setF({ title: '', company: '', url: '', location: '', description: '' });
  };
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: val(e) });
  const ics = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toIcs(jobs)], { type: 'text/calendar' }));
    a.download = 'bewerbungen-termine.ics';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const shown = jobs.filter((j) => filter === 'alle' || !['Abgelehnt', 'Zurückgezogen'].includes(j.status));
  return (
    <section>
      <h1>Bewerbungen</h1>
      <form class="card row" onSubmit={add}>
        <input placeholder="Stelle" value={f.title} onInput={set('title')} required />
        <input placeholder="Firma" value={f.company} onInput={set('company')} required />
        <input placeholder="Link (optional)" type="url" value={f.url} onInput={set('url')} />
        <input placeholder="Ort (optional)" value={f.location} onInput={set('location')} />
        <textarea rows={3} style="flex-basis:100%" placeholder="Anzeigentext einfügen (optional, für die KI-Bewertung)" value={f.description} onInput={set('description')} />
        <button>Hinzufügen</button>
      </form>
      <div class="row" style="margin-bottom:12px">
        <button class={filter === 'aktiv' ? '' : 'ghost'} onClick={() => setFilter('aktiv')}>aktiv</button>
        <button class={filter === 'alle' ? '' : 'ghost'} onClick={() => setFilter('alle')}>alle</button>
        <button class="ghost" onClick={ics}>📅 Termine als Kalender (.ics)</button>
      </div>
      <ul class="list">
        {shown.map((j) => <JobCard j={j} />)}
        {!shown.length && <li class="muted">Noch keine Einträge.</li>}
      </ul>
    </section>
  );
}
