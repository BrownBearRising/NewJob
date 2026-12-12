// Lebenslauf auf eine Stelle zuschneiden: Master als Übersicht für Claude, Ergebnis als eigene Variante pro Stelle.
import { has } from './checks';
import type { CvVariant, MasterCv } from './model';

/** Master mit IDs für den Zuschnitt – ohne Name, Kontaktdaten und Firmennamen der Stationen. */
export function masterOutline(m: MasterCv): string {
  return [
    'Kurzprofile:',
    ...m.summaries.map((s) => `[${s.id}] ${s.label}: ${s.text}`),
    '',
    'Stationen (nie ganz ausblenden, nur einzelne Stichpunkte):',
    ...m.experience.flatMap((e) => [`${e.title} (${e.from} – ${e.to})`, ...e.bullets.map((b) => `  [${b.id}] ${b.text}`)]),
    '',
    'Projekte:',
    ...m.projects.flatMap((p) => [`[${p.id}] Projekt: ${p.title} (${p.role})`, ...p.bullets.map((b) => `  [${b.id}] ${b.text}`)]),
    '',
    'Kenntnisgruppen:',
    ...m.skills.map((s) => `[${s.id}] ${s.group}: ${s.items}`),
  ].join('\n');
}

/** IDs, die der Zuschnitt ausblenden darf: Stichpunkte, ganze Projekte, Kenntnisgruppen (keine ganzen Stationen → keine Lücken). */
export const hideableIds = (m: MasterCv) =>
  new Set([...m.experience.flatMap((e) => e.bullets.map((b) => b.id)), ...m.projects.flatMap((p) => [p.id, ...p.bullets.map((b) => b.id)]), ...m.skills.map((s) => s.id)]);

const cleanTitle = (t: string) => t.replace(/\s*\((m|w|d|f|x|\/|\s|\*|all genders?)+\)/gi, '').trim();

/** Eigene Variante für eine Stelle: Kopie der Basis plus Vorschlag (Kurzprofil, Titelzeile, zusätzliche Ausblendungen). */
export function jobVariant(m: MasterCv, base: CvVariant | undefined, job: { id: string; company: string; title: string }, s?: { summaryId: string; headline: string; hide: string[] }): CvVariant {
  return {
    name: `${job.company} – ${cleanTitle(job.title)}`,
    headline: s?.headline || base?.headline || m.headline,
    summaryId: s?.summaryId || base?.summaryId || m.summaries[0]?.id || '',
    hidden: { ...(base?.hidden ?? {}), ...Object.fromEntries((s?.hide ?? []).map((id) => [id, true])) },
    jobId: job.id,
  };
}

export type KeywordChange = { change: 'skill' | 'bullet'; targetId: string; text: string };

/** Übernimmt einen ausgewählten Begriff in den Master: an Kenntnisgruppe anhängen (nicht doppelt) oder Stichpunkt ersetzen (ID bleibt). */
export function applyKeyword(m: MasterCv, k: KeywordChange): void {
  if (k.change === 'skill') {
    const g = m.skills.find((s) => s.id === k.targetId);
    if (g && !has(g.items, k.text)) g.items = g.items.trim() ? `${g.items}, ${k.text}` : k.text;
    return;
  }
  for (const b of [...m.experience, ...m.projects].flatMap((x) => x.bullets)) if (b.id === k.targetId) b.text = k.text;
}
