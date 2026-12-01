import { useDocs } from '../hooks';
import type { Job } from './Jobs';

export function Dashboard() {
  const jobs = useDocs<Job>('job');
  const open = jobs.filter((j) => !['Abgelehnt', 'Zurückgezogen', 'Angebot'].includes(j.status)).length;
  return (
    <section>
      <h1>Übersicht</h1>
      <div class="grid">
        <div class="card stat"><b>{jobs.length}</b><span>Stellen gesamt</span></div>
        <div class="card stat"><b>{open}</b><span>Aktiv</span></div>
        <div class="card stat"><b>{jobs.filter((j) => j.status === 'Interview').length}</b><span>Interviews</span></div>
      </div>
      <p class="muted">Phase 1 – Fundament. Tracker, Dokumente und Jobsuche folgen in den nächsten Phasen.</p>
    </section>
  );
}
