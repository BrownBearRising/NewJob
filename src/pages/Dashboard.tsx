import { useEffect, useState } from 'preact/hooks';
import { useDocs } from '../hooks';
import { list, save } from '../store';
import { due, followUpMail, markFollowedUp, type Job } from '../tracker';
import { WEEK_GOAL, weekProgress, type Triage } from '../triage';
import type { MasterCv } from '../cv/model';
import { newNote, NOTES_ID, type CvNote } from '../cv/notes';

export function Dashboard() {
  const jobs = useDocs<Job>('job');
  const week = weekProgress(useDocs<Triage>('triage'), jobs);
  const [name, setName] = useState('');
  useEffect(() => {
    list<MasterCv>('cv-master').then((m) => setName(m[0]?.name ?? ''));
  }, []);
  const active = jobs.filter((j) => !['Abgelehnt', 'Zurückgezogen', 'Angebot'].includes(j.status));
  const sent = jobs.filter((j) => j.appliedAt).length;
  const answered = jobs.filter((j) => ['Rückmeldung', 'Interview', 'Angebot', 'Abgelehnt'].includes(j.status)).length;
  const dues = jobs.map((j) => ({ j, d: due(j) })).filter((x) => x.d).sort((a, b) => a.d!.date.localeCompare(b.d!.date));
  return (
    <section>
      <h1>Übersicht</h1>
      <div class="card">
        <h2>Diese Woche</h2>
        <p>
          <b>{week.marked}</b> von mind. {WEEK_GOAL.marked} markiert{week.marked >= WEEK_GOAL.marked && ' ✓'} · <b>{week.sent}</b> von mind. {WEEK_GOAL.sent} abgeschickt{week.sent >= WEEK_GOAL.sent && ' ✓'}
        </p>
        <p class="muted">Radar-Treffer, die du seit Montag in der <a href="#/inbox">Inbox</a> auf „Merken“ oder „Bewerben“ gesetzt hast, und Bewerbungen daraus mit Status „Versendet“.</p>
        {week.open.length > 0 && (
          <>
            <p><b>Angelegt, noch nicht abgeschickt ({week.open.length}):</b></p>
            <ul>{week.open.map((j) => <li><a href={`#/cv?job=${j.id}`}>{j.company} – {j.title}</a></li>)}</ul>
          </>
        )}
      </div>
      <div class="card">
        <h2>Heute fällig ({dues.length})</h2>
        {!dues.length && <p class="muted">Nichts fällig. Nachfass-Termine entstehen automatisch, wenn du eine Bewerbung auf „Versendet“ setzt (nach 14 Tagen).</p>}
        <ul class="list">
          {dues.map(({ j, d }) => {
            const mail = followUpMail(j, name);
            return (
              <li class="arow">
                <div><b>{d!.kind === 'interview' ? '🗓 Interview' : '📨 Nachfassen'}</b> · {j.company} – {j.title}</div>
                <div class="muted">{d!.kind === 'interview' ? d!.date.replace('T', ' ') : d!.overdueDays > 0 ? `seit ${d!.overdueDays} Tagen fällig` : 'heute'}</div>
                {d!.kind === 'followup' && (
                  <div class="row">
                    <a class="btnlink" href={mail.href}>✉ E-Mail-Entwurf</a>
                    <button class="ghost" onClick={() => navigator.clipboard?.writeText(`${mail.subject}\n\n${mail.body}`)}>Text kopieren</button>
                    <button class="ghost" onClick={() => save<Job>('job', markFollowedUp(j), j.id)}>✓ Nachgefasst (+7 Tage)</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div class="grid">
        <div class="card stat"><b>{active.length}</b><span>Aktiv</span></div>
        <div class="card stat"><b>{sent}</b><span>Versendet</span></div>
        <div class="card stat"><b>{sent ? Math.round((answered / sent) * 100) : 0} %</b><span>Rücklauf</span></div>
        <div class="card stat"><b>{jobs.filter((j) => j.status === 'Interview').length}</b><span>Interviews</span></div>
      </div>
      <QuickNote />
    </section>
  );
}

/** Schnell festhalten, was bei der Arbeit passiert ist; ausgearbeitet wird in Lebenslauf → Master bearbeiten → ④ Neues. */
function QuickNote() {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const add = async () => {
    const items = (await list<{ items: CvNote[] }>(NOTES_ID))[0]?.items ?? [];
    await save(NOTES_ID, { items: [newNote(text), ...items] }, NOTES_ID);
    setText('');
    setMsg('Notiert. Ausarbeiten unter Lebenslauf → Master bearbeiten → ④ Neues.');
  };
  return (
    <div class="card">
      <h2>Neues notieren</h2>
      <p class="muted">Kurz festhalten, was du bei der Arbeit gemacht oder erreicht hast – ausformuliert wird später. Keine internen Namen nötig.</p>
      <textarea rows={2} value={text} onInput={(e) => (setText((e.target as HTMLTextAreaElement).value), setMsg(''))} />
      <div class="row" style="margin-top:8px"><button disabled={!text.trim()} onClick={add}>Notieren</button></div>
      {msg && <p role="status" class="muted">{msg}</p>}
    </div>
  );
}
