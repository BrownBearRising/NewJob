import type { ScreenResult } from './cv/screen';
import type { AiResult } from './radar/types';
// Bewerbungs-Tracker: Status-Logik, Fälligkeiten, Kalender-Export, Nachfass-Mail.
import { salutation } from './cv/letter';

export const STATUS = ['Inbox', 'Vorbereitung', 'Versendet', 'Rückmeldung', 'Interview', 'Angebot', 'Abgelehnt', 'Zurückgezogen'] as const;
export type Status = (typeof STATUS)[number];
export const CLOSED: Status[] = ['Angebot', 'Abgelehnt', 'Zurückgezogen'];
export const UNSENT: Status[] = ['Inbox', 'Vorbereitung']; // angelegt, aber noch nicht abgeschickt
export const FOLLOW_UP_DAYS = 14;

export interface HistoryItem { at: string; text: string }
export interface Job {
  title: string;
  company: string;
  url: string;
  location?: string;
  ai?: AiResult; // KI-Bewertung (Radar oder manuell, gleicher Maßstab)
  screen?: ScreenResult; // Bewertung des Lebenslaufs gegen die Anzeige
  status: Status;
  description?: string;
  source?: string;
  score?: number;
  appliedAt?: string; // yyyy-mm-dd
  followUpAt?: string; // yyyy-mm-dd
  interviewAt?: string; // yyyy-mm-ddThh:mm
  contact?: string; // „Frau Müller“
  contactEmail?: string;
  salary?: string; // z. B. „70–80k“
  notes?: string;
  history?: HistoryItem[];
}

export const isoDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return isoDay(d);
};

/** Neuer Status + automatische Daten (Versendet → Bewerbungsdatum und Nachfassen in 14 Tagen). */
export function withStatus(j: Job, status: Status, today = isoDay()): Job {
  const n: Job = { ...j, status, history: [...(j.history ?? []), { at: today, text: `Status: ${status}` }] };
  if (status === 'Versendet') {
    n.appliedAt = j.appliedAt || today;
    n.followUpAt = j.followUpAt || addDays(n.appliedAt, FOLLOW_UP_DAYS);
  }
  if (CLOSED.includes(status) || status === 'Interview') n.followUpAt = undefined;
  return n;
}

export function markFollowedUp(j: Job, today = isoDay(), nextInDays = 7): Job {
  return { ...j, followUpAt: addDays(today, nextInDays), history: [...(j.history ?? []), { at: today, text: 'Nachgefasst' }] };
}

export interface Due { kind: 'followup' | 'interview'; date: string; overdueDays: number }
/** Fälliges: Nachfassen (heute/überfällig) und Interviews der nächsten 7 Tage. */
export function due(j: Job, today = isoDay()): Due | undefined {
  if (j.interviewAt && !CLOSED.includes(j.status)) {
    const d = j.interviewAt.slice(0, 10);
    if (d >= today && d <= addDays(today, 7)) return { kind: 'interview', date: j.interviewAt, overdueDays: 0 };
  }
  if (j.followUpAt && !CLOSED.includes(j.status) && j.followUpAt <= today) {
    const od = Math.round((Date.parse(today) - Date.parse(j.followUpAt)) / 86400_000);
    return { kind: 'followup', date: j.followUpAt, overdueDays: od };
  }
  return undefined;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = (line: string) => line.match(/.{1,73}/g)!.join('\r\n ');
/** iCalendar mit Nachfass-Terminen (ganztägig) und Interviews (1 h). */
export function toIcs(jobs: (Job & { id: string })[], stamp = new Date()): string {
  const dt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NewJob//Bewerbungs-Manager//DE', 'CALSCALE:GREGORIAN'];
  for (const j of jobs) {
    if (CLOSED.includes(j.status)) continue;
    if (j.followUpAt) {
      const d = j.followUpAt.replace(/-/g, '');
      out.push('BEGIN:VEVENT', `UID:followup-${j.id}@newjob`, `DTSTAMP:${dt(stamp)}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(j.followUpAt, 1).replace(/-/g, '')}`, fold(`SUMMARY:${esc(`Nachfassen: ${j.company} – ${j.title}`)}`), 'END:VEVENT');
    }
    if (j.interviewAt) {
      const start = new Date(j.interviewAt);
      if (!isNaN(start.getTime())) {
        const end = new Date(start.getTime() + 3600_000);
        out.push('BEGIN:VEVENT', `UID:interview-${j.id}@newjob`, `DTSTAMP:${dt(stamp)}`, `DTSTART:${dt(start)}`, `DTEND:${dt(end)}`, fold(`SUMMARY:${esc(`Interview: ${j.company} – ${j.title}`)}`), 'END:VEVENT');
      }
    }
  }
  out.push('END:VCALENDAR');
  return out.join('\r\n') + '\r\n';
}

const fmt = (day?: string) => (day ? new Date(day + 'T12:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' }) : '');
export function followUpMail(j: Job, name: string): { subject: string; body: string; href: string } {
  const subject = `Nachfrage zu meiner Bewerbung als ${j.title}`;
  const body = `${salutation(j.contact ?? '')}

${j.appliedAt ? `am ${fmt(j.appliedAt)} habe` : 'vor einiger Zeit habe'} ich mich bei ${j.company} als ${j.title} beworben. Ich interessiere mich weiterhin sehr für die Position und möchte mich nach dem aktuellen Stand des Auswahlverfahrens erkundigen.

Für Rückfragen oder ein Gespräch stehe ich gern zur Verfügung.

Mit freundlichen Grüßen
${name}`;
  const href = `mailto:${encodeURIComponent(j.contactEmail ?? '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { subject, body, href };
}
