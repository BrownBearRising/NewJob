// Fragen zum Master (Schritt ②) und Leitplanken für KI-Vorschläge (Schritt ③).
import type { MasterCv } from './model';
import { endYear, groupsOf, PLACEHOLDER } from './status';

export interface CvQuestion {
  key: string;
  ownerId: string; // Station oder Projekt
  bulletId: string;
  question: string;
  hint?: string;
  placeholder?: string; // Platzhalter im Text, z. B. „[c: Anzahl Fachbereiche]“
  answer?: string;
  state: 'open' | 'answered' | 'unknown' | 'later' | 'applied';
}

const TAG = /^\[(?:[a-z]:\s*)?(.*)\]$/s;

/** Jeder Platzhalter im Text wird zu einer offenen Frage. */
export function placeholderQuestions(m: MasterCv): CvQuestion[] {
  return groupsOf(m).flatMap((g) =>
    g.bullets.flatMap((b) =>
      (b.text.match(PLACEHOLDER) ?? []).map((p) => {
        const q = p.match(TAG)?.[1].trim() ?? '';
        return { key: `${b.id}:${p}`, ownerId: g.id, bulletId: b.id, question: q && q !== '?' ? q : 'Welcher Wert gehört hierhin?', placeholder: p, state: 'open' as const };
      }),
    ),
  );
}

/** Gespeicherte Fragen mit dem aktuellen Master abgleichen: Antworten behalten, Erledigtes und Verwaistes entfernen, neue Platzhalter ergänzen. */
export function mergeQuestions(stored: CvQuestion[], m: MasterCv): CvQuestion[] {
  const text = new Map(groupsOf(m).flatMap((g) => g.bullets.map((b) => [b.id, b.text] as const)));
  const keep = stored
    .filter((q) => text.has(q.bulletId) && (q.placeholder ? text.get(q.bulletId)!.includes(q.placeholder) : q.state !== 'applied'))
    .map((q) => (q.placeholder && q.state === 'applied' ? { ...q, state: 'open' as const } : q)); // Platzhalter steht noch im Text
  const known = new Set(keep.map((q) => q.key));
  return [...keep, ...placeholderQuestions(m).filter((q) => !known.has(q.key))];
}

/** Stichpunkt in [vorher, Platzhalter, nachher] teilen, damit die Frage ihre Stelle im Text zeigt. */
export function markPlaceholder(text: string, placeholder?: string): [string, string, string] {
  const i = placeholder ? text.indexOf(placeholder) : -1;
  return i < 0 ? [text, '', ''] : [text.slice(0, i), placeholder!, text.slice(i + placeholder!.length)];
}

const NUM = /(?<![A-Za-zÄÖÜäöüß])\d[\d.,]*/g;
const nums = (s: string) => (s.match(NUM) ?? []).map((n) => n.replace(/[.,]+$/, '').replace(/[.,]/g, ''));

/** Zahlen im Vorschlag, die in der Quelle (alter Text + Antworten) nicht vorkommen. Platzhalter zählen nicht als Quelle. */
export function numbersNotIn(source: string, text: string): string[] {
  const have = new Set(nums(source.replace(PLACEHOLDER, '')));
  return [...new Set(nums(text))].filter((n) => !have.has(n));
}

/** Berufserfahrung ab der ersten Station, die 2018 oder später endete (für das Kurzprofil). */
export function experienceSince(m: MasterCv, now = new Date()): string | null {
  const starts = m.experience
    .filter((e) => endYear(e.to) >= 2018)
    .map((e) => { const [, mm, yyyy] = e.from.match(/(?:(\d{1,2})\/)?(\d{4})/) ?? []; return { from: e.from, at: new Date(Number(yyyy), Number(mm ?? 1) - 1) }; })
    .filter((s) => !isNaN(s.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  if (!starts.length) return null;
  const years = Math.floor((now.getTime() - starts[0].at.getTime()) / (365.25 * 24 * 3600 * 1000));
  return `Berufserfahrung seit ${starts[0].from}, also ${years} Jahre`;
}
