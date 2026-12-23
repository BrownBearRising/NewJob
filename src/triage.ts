// Bearbeitungsstand der Radar-Treffer (Merken, Bewerben, Verwerfen).
import type { Job as RJob } from './radar/types';
import type { Doc } from './store';

export interface Triage {
  jobId: string;
  state: 'merken' | 'verworfen' | 'beworben';
  reason?: string;
  job?: Pick<RJob, 'title' | 'company' | 'url' | 'location'> & { description?: string };
}
/** Was Merken/Bewerben von einem Treffer braucht; Quelle und Bewertung fehlen, wenn er nicht mehr in der Inbox steht. */
export type Hit = { id: string } & NonNullable<Triage['job']> & Partial<Pick<RJob, 'source' | 'score' | 'ai'>>;

export const NEW_DAYS = 7;
/** Wochenziel aus dem Fertig-Kriterium (CLAUDE.md). */
export const WEEK_GOAL = { marked: 5, applied: 1 };

/** Neu = noch nicht bearbeitet und in den letzten 7 Tagen erstmals gesehen (nicht nur vom letzten Radar-Lauf). */
export const isFresh = (firstSeen: string, t: Triage | undefined, now = Date.now()): boolean => !t && now - Date.parse(firstSeen) <= NEW_DAYS * 86400_000;

/** Den Anzeigentext nur beim Merken sichern: „Bewerben“ legt ihn im Tracker ab, „Verwerfen“ braucht ihn nicht (hält die Sync-Datei klein). */
export function toTriage({ id, title, company, url, location, description }: Hit, state: Triage['state'], reason?: string): Triage {
  return { jobId: id, state, reason, job: { title, company, url, location, ...(state === 'merken' ? { description } : {}) } };
}

/** Gemerkte Treffer, deren Anzeige nicht mehr in der Radar-Inbox steht. */
export function goneMarked(triage: Triage[], inbox: { id: string }[]): Hit[] {
  const ids = new Set(inbox.map((j) => j.id));
  return triage.flatMap((t) => (t.state === 'merken' && t.job && !ids.has(t.jobId) ? [{ id: t.jobId, ...t.job }] : []));
}

/** Seit Montag (Ortszeit) markierte Treffer nach letzter Änderung; „Bewerben“ zählt auch als markiert. */
export function weekProgress(triage: Doc<Triage>[], now = new Date()): { marked: number; applied: number } {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
  const week = triage.filter((t) => t.updatedAt >= monday && t.state !== 'verworfen');
  return { marked: week.length, applied: week.filter((t) => t.state === 'beworben').length };
}
