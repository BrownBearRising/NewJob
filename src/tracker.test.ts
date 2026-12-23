import { describe, expect, it } from 'vitest';
import { addDays, due, followUpMail, markFollowedUp, toIcs, withStatus, type Job } from './tracker';

const j: Job = { title: 'Testmanager', company: 'ACME', url: 'u', status: 'Vorbereitung' };
describe('Tracker', () => {
  it('Versendet setzt Datum + Nachfassen in 14 Tagen', () => {
    const n = withStatus(j, 'Versendet', '2026-12-02');
    expect(n.appliedAt).toBe('2026-12-02');
    expect(n.followUpAt).toBe('2026-12-16');
    expect(n.history?.at(-1)?.text).toBe('Status: Versendet');
  });
  it('Interview/Absage entfernt Nachfassen', () => {
    expect(withStatus({ ...j, followUpAt: '2026-12-16' }, 'Abgelehnt', '2026-12-03').followUpAt).toBeUndefined();
  });
  it('fällig/überfällig', () => {
    const n = withStatus(j, 'Versendet', '2026-12-02');
    expect(due(n, '2026-12-15')).toBeUndefined();
    expect(due(n, '2026-12-18')).toMatchObject({ kind: 'followup', overdueDays: 2 });
    expect(due(markFollowedUp(n, '2026-12-18'), '2026-12-18')).toBeUndefined();
  });
  it('Interview in den nächsten 7 Tagen', () => {
    expect(due({ ...j, status: 'Interview', interviewAt: '2026-12-05T10:00' }, '2026-12-02')?.kind).toBe('interview');
  });
  it('addDays über Monatsgrenze', () => expect(addDays('2026-12-25', 10)).toBe('2027-01-04'));
  it('ICS', () => {
    const ics = toIcs([{ ...withStatus(j, 'Versendet', '2026-12-02'), id: 'a', interviewAt: '2026-12-20T10:00' }], new Date('2026-12-02T00:00:00Z'));
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261216');
    expect(ics).toContain('SUMMARY:Nachfassen: ACME – Testmanager');
    expect(ics).toContain('UID:interview-a@newjob');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
  it('ICS maskiert Semikolon und Komma', () => {
    const ics = toIcs([{ ...withStatus({ ...j, title: 'Test; HiL, SiL' }, 'Versendet', '2026-12-02'), id: 'a' }]);
    expect(ics).toContain('SUMMARY:Nachfassen: ACME – Test\\; HiL\\, SiL');
  });
  it('Nachfass-Mail', () => {
    const m = followUpMail({ ...withStatus(j, 'Versendet', '2026-12-02'), contact: 'Frau Müller', contactEmail: 'm@acme.de' }, 'Max Muster');
    expect(m.body).toContain('Sehr geehrte Frau Müller,');
    expect(m.body).toContain('am 02. Dezember 2026 habe ich mich bei ACME als Testmanager beworben');
    expect(m.href.startsWith('mailto:m%40acme.de?subject=')).toBe(true);
  });
});
