import { save } from '../store';
import { UNSENT, withStatus, type Job } from '../tracker';

/** Letzter Schritt bei den Unterlagen einer Stelle: Anzeige öffnen, Bewerbung abschicken, als versendet markieren. */
export function MarkSent({ job }: { job: Job & { id: string } }) {
  return (
    <div class="row" style="margin-top:8px">
      {job.url && <a class="btnlink" href={job.url} target="_blank" rel="noopener noreferrer">Anzeige öffnen</a>}
      {UNSENT.includes(job.status) ? (
        <button onClick={() => save<Job>('job', withStatus(job, 'Versendet'), job.id)}>✓ Bewerbung bei {job.company} als versendet markieren</button>
      ) : (
        <span>✓ {job.company}: {job.status}{job.appliedAt && `, beworben am ${job.appliedAt}`}{job.followUpAt && `, nachfassen am ${job.followUpAt}`}</span>
      )}
    </div>
  );
}
