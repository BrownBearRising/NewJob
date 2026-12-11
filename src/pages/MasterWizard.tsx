// Geführter Ablauf über dem Master-Editor. Stufe 1: ① Stand und ⑤ Abschluss; ② – ④ folgen.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { MasterCv } from '../cv/model';
import { masterStatus, wordingThemes, type Override } from '../cv/status';
import { loadInbox } from '../radar/client';
import type { Job } from '../radar/types';
import { list } from '../store';
import { loadConfig } from '../sync';

const STEPS = ['① Stand', '② Fragen', '③ Formulieren', '④ Neues', '⑤ Prüfen & übernehmen'];
const READY = [0, 4];

export function MasterWizard({ m }: { m: MasterCv }) {
  const [step, setStep] = useState(0);
  const [jobs, setJobs] = useState<Job[] | null | undefined>(undefined); // undefined = lädt, null = nicht verfügbar
  const [ov, setOv] = useState<Record<string, Override>>({});

  useEffect(() => {
    (async () => {
      const notes = await list<{ overrides: Record<string, Override> }>('analysis-note');
      if (notes[0]) setOv(notes[0].overrides ?? {});
      const c = await loadConfig();
      const inbox = c ? await loadInbox(c).catch(() => null) : null;
      setJobs(inbox?.jobs ?? null);
    })();
  }, []);

  const checks = useMemo(() => masterStatus(m, jobs === undefined ? ['Analyse lädt …'] : jobs && wordingThemes(m, jobs, ov)), [m, jobs, ov]);
  const open = checks.filter((c) => !c.ok);

  return (
    <div class="card">
      <h2>Master fertigstellen</h2>
      <div class="row">
        {STEPS.map((s, i) => (
          <button class={step === i ? '' : 'ghost'} disabled={!READY.includes(i)} title={READY.includes(i) ? '' : 'kommt in Stufe 2/3'} onClick={() => setStep(i)}>{s}</button>
        ))}
      </div>
      <p class="muted">② – ④ folgen als Nächstes. Bis dahin: Punkte unten im Editor direkt bearbeiten.</p>
      {step === 0 && (open.length ? open.map((c) => (
        <div class="arow">
          <b>{c.todo}</b>
          <ul>{c.open.map((o) => <li>{o}</li>)}</ul>
          {c.id === 'wording' && <a href="#/analyse">Details in der Analyse →</a>}
        </div>
      )) : <p>Nichts offen.</p>)}
      {step === 4 && (
        <>
          <ul class="list">{checks.map((c) => <li class="arow">{c.ok ? '✓' : '✗'} {c.label}</li>)}</ul>
          <p><b>{open.length ? `${open.length} von ${checks.length} Prüfungen offen – Details unter ① Stand.` : '✓ Master abgeschlossen.'}</b></p>
          <p class="muted">Änderungen am Master werden automatisch gespeichert.</p>
        </>
      )}
    </div>
  );
}
