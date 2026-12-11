// Schritt ④ Neues: Notizen (Erfolgs-Log) und Einfügen neuer Stichpunkte in den Master.
import { uid, type MasterCv } from './model';

export const NOTES_ID = 'cv-notes';
/** open = noch nicht eingearbeitet; done = als Stichpunkt übernommen (bleibt als Log mit Datum). */
export interface CvNote { id: string; text: string; createdAt: string; state: 'open' | 'done'; doneAt?: string; result?: string; target?: string }
export type Target = { kind: 'existing'; id: string } | { kind: 'new'; title: string; role: string; context: string; period: string };

const day = (d: Date) => d.toISOString().slice(0, 10);
export const newNote = (text: string, now = new Date()): CvNote => ({ id: uid(), text: text.trim(), createdAt: day(now), state: 'open' });
export const sinceMonth = (d: Date) => `seit ${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/** Hängt den Stichpunkt an (verändert m, für update()); gibt die Bezeichnung des Ziels zurück. */
export function insertBullet(m: MasterCv, t: Target, text: string): string {
  const bullet = { id: uid(), text };
  if (t.kind === 'new') {
    m.projects.push({ id: uid(), title: t.title, role: t.role, context: t.context, period: t.period, bullets: [bullet] });
    return t.title;
  }
  const e = m.experience.find((x) => x.id === t.id);
  if (e) return e.bullets.push(bullet), e.company || e.title;
  const p = m.projects.find((x) => x.id === t.id);
  if (p) return p.bullets.push(bullet), p.title;
  throw new Error('Ziel nicht gefunden');
}
