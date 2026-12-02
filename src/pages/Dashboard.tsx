import { useEffect, useState } from 'preact/hooks';
import { useDocs } from '../hooks';
import { list, save } from '../store';
import { due, followUpMail, markFollowedUp, type Job } from '../tracker';
import type { MasterCv } from '../cv/model';

export function Dashboard() {
  const jobs = useDocs<Job>('job');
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
    </section>
  );
}
