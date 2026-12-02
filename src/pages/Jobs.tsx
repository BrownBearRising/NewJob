import { useState } from 'preact/hooks';
import { useDocs } from '../hooks';
import { remove, save } from '../store';

export const STATUS = ['Inbox', 'Vorbereitung', 'Versendet', 'Rückmeldung', 'Interview', 'Angebot', 'Abgelehnt', 'Zurückgezogen'] as const;
export interface Job {
  title: string;
  company: string;
  url: string;
  status: (typeof STATUS)[number];
  description?: string;
  source?: string;
  score?: number;
}

/** Platzhalter für Phase 2: beweist Speichern/Verschlüsselung/Sync. */
export function Jobs() {
  const jobs = useDocs<Job>('job');
  const [f, setF] = useState({ title: '', company: '', url: '' });
  const add = async (e: Event) => {
    e.preventDefault();
    await save<Job>('job', { ...f, status: 'Inbox' });
    setF({ title: '', company: '', url: '' });
  };
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  return (
    <section>
      <h1>Bewerbungen</h1>
      <form class="card row" onSubmit={add}>
        <input placeholder="Stelle" value={f.title} onInput={set('title')} required />
        <input placeholder="Firma" value={f.company} onInput={set('company')} required />
        <input placeholder="Link (optional)" type="url" value={f.url} onInput={set('url')} />
        <button>Hinzufügen</button>
      </form>
      <ul class="list">
        {jobs.map((j) => (
          <li class="card">
            <div>
              <b>{j.title}</b> · {j.company}
              {j.url && <> · <a href={j.url} target="_blank" rel="noopener noreferrer">Anzeige</a></>}
            </div>
            <div class="row">
              <select value={j.status} onChange={(e) => save<Job>('job', { ...j, status: (e.target as HTMLSelectElement).value as Job['status'] }, j.id)}>
                {STATUS.map((s) => <option>{s}</option>)}
              </select>
              <button class="ghost" onClick={() => remove(j.id)} aria-label="Löschen">🗑</button>
            </div>
          </li>
        ))}
        {!jobs.length && <li class="muted">Noch keine Einträge.</li>}
      </ul>
    </section>
  );
}
