// Stand des Master-Lebenslaufs für den Assistenten: ① zeigt die offenen Punkte, ⑤ die Abschluss-Checkliste.
import { analyze, type Status } from '../analysis/themes';
import type { Job } from '../radar/types';
import { has, KEYWORDS } from './checks';
import { cvToText, type Bullet, type MasterCv } from './model';

export type Override = 'have' | 'gap' | 'ignore';
/** label = Ziel (Checkliste in ⑤), todo = Überschrift der offenen Punkte (①). */
export interface Check { id: 'placeholders' | 'numbers' | 'wording' | 'skills' | 'pending'; label: string; todo: string; ok: boolean; open: string[] }

const MIN_NUMBERS = 2;
const RECENT_END = 2018; // Stationen, die vorher endeten, werden gekürzt statt beziffert
export const PLACEHOLDER = /\[[^\]]+\]/g;
/** Werkzeuge, Standards und Methoden, die in die Kenntnisse gehören, sobald ein Stichpunkt sie nennt. */
const LISTABLE = ['HiL', 'SiL', 'Hardware-in-the-Loop', 'SOME/IP', 'Automotive Ethernet', 'CAN', 'Wireshark', 'CANoe', 'ecu.test', 'Codebeamer', 'Polarion', 'DOORS', 'Jira', 'Xray', 'TestRail', 'Python', 'Git', 'Docker', 'Linux', 'CI/CD', 'Jenkins', 'Scrum', 'SAFe', 'Kanban', 'PMP', 'PRINCE2', 'IPMA', 'ISTQB', 'ASPICE', 'ISO 26262', 'V-Modell', 'MBSE', 'SysML'];

/** Gesamter Lebenslauf-Text inkl. aller Kurzprofile, ohne Ausblendungen. */
export const masterText = (m: MasterCv) => cvToText(m, { name: '', headline: '', summaryId: m.summaries[0]?.id ?? '', hidden: {} }) + '\n' + m.summaries.map((s) => s.text).join('\n');

export const effStatus = (ov: Record<string, Override>, id: string, auto: Status): Status | 'ignore' =>
  ov[id] === 'ignore' ? 'ignore' : ov[id] === 'have' ? 'wording' : ov[id] === 'gap' ? 'gap' : auto;

const relevantTexts = (jobs: Job[], minScore: number) => jobs.filter((j) => j.fullText && (j.combined ?? j.score ?? 0) >= minScore).map((j) => `${j.title}\n${j.description}`);

/** Themen unter „Formulierung“, berechnet wie in der Analyse-Ansicht. */
export function wordingThemes(m: MasterCv, jobs: Job[], ov: Record<string, Override>, minScore = 55): string[] {
  return analyze(relevantTexts(jobs, minScore), masterText(m)).filter((r) => effStatus(ov, r.theme.id, r.status) === 'wording').map((r) => r.theme.name);
}

/** Häufigste Fachbegriffe in den passenden Radar-Anzeigen (für Formulierungsvorschläge). */
export function jobKeywords(jobs: Job[], limit = 15, minScore = 55): string[] {
  const texts = relevantTexts(jobs, minScore);
  return KEYWORDS.map((k) => ({ k, n: texts.filter((t) => has(t, k)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
    .map((x) => x.k);
}

export const endYear = (to: string) => (!to.trim() || /heute|today|present/i.test(to) ? Infinity : Math.max(0, ...(to.match(/\d{4}/g) ?? []).map(Number)));
// Ziffern direkt hinter Buchstaben (F1, ISO26262) sind Namen, keine Mengenangaben
export const hasNumber = (text: string) => /(?<![A-Za-zÄÖÜäöüß])\d/.test(text.replace(PLACEHOLDER, ''));
const withNumber = (bs: Bullet[]) => bs.filter((x) => hasNumber(x.text)).length;

/** Stationen und Projekte mit ihren Stichpunkten; recent = muss beziffert werden. */
export const groupsOf = (m: MasterCv) => [
  ...m.experience.map((e) => ({ id: e.id, label: e.company || e.title, bullets: e.bullets, recent: endYear(e.to) >= RECENT_END, needsNumbers: false })),
  ...m.projects.map((p) => ({ id: p.id, label: p.title, bullets: p.bullets, recent: true, needsNumbers: false })),
].map((g) => ({ ...g, needsNumbers: g.recent && withNumber(g.bullets) < MIN_NUMBERS }));

/** wording = Ergebnis von wordingThemes, oder null, wenn die Analyse nicht verfügbar ist; pending = offene Fragen (②) und Notizen (④). */
export function masterStatus(m: MasterCv, wording: string[] | null, pending: string[] = []): Check[] {
  const groups = groupsOf(m);
  const texts = [...groups.flatMap((g) => g.bullets.map((x) => ({ label: g.label, text: x.text }))), ...m.summaries.map((s) => ({ label: s.label || 'Kurzprofil', text: s.text }))];

  const placeholders = texts.flatMap((t) => (t.text.match(PLACEHOLDER) ?? []).map((p) => `${t.label}: ${p}`));
  const numbers = groups
    .filter((g) => g.needsNumbers)
    .map((g) => `${g.label}: ${withNumber(g.bullets)} von ${g.bullets.length} Stichpunkten mit Zahl`);
  const known = [...m.skills.map((s) => `${s.group} ${s.items}`), ...m.certs.map((c) => c.text)].join('\n');
  const used = texts.map((t) => t.text.replace(PLACEHOLDER, '')).join('\n'); // Fragen in Platzhaltern sind keine Aussagen
  const skills = LISTABLE.filter((k) => has(used, k) && !has(known, k));
  const analysis = wording ?? ['Analyse nicht verfügbar – Sync einrichten und Radar laufen lassen'];

  return [
    { id: 'placeholders', label: 'Keine Platzhalter mehr', todo: 'Offene Platzhalter (fehlende Zahlen oder Bestätigungen)', ok: !placeholders.length, open: placeholders },
    { id: 'numbers', label: `Je Station (ab ${RECENT_END}) und Projekt mindestens ${MIN_NUMBERS} Stichpunkte mit Zahl`, todo: `Zu wenige Stichpunkte mit Zahl (Ziel: mindestens ${MIN_NUMBERS} je Station ab ${RECENT_END} und je Projekt)`, ok: !numbers.length, open: numbers },
    { id: 'wording', label: 'Analyse: nichts mehr unter „Formulierung“', todo: 'Laut Analyse besser formulieren', ok: wording !== null && !wording.length, open: analysis },
    { id: 'skills', label: 'Werkzeuge und Standards aus den Stichpunkten stehen bei den Kenntnissen', todo: 'In Stichpunkten genannt, aber nicht bei den Kenntnissen', ok: !skills.length, open: skills },
    { id: 'pending', label: 'Keine offenen Fragen oder Notizen', todo: 'Noch offen in ② Fragen oder ④ Neues', ok: !pending.length, open: pending },
  ];
}
