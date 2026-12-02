import { describe, expect, it } from 'vitest';
import { checkCv } from './checks';
import { cvToText, emptyMaster, fileBase, type CvVariant, type MasterCv } from './model';

const m: MasterCv = {
  ...emptyMaster(), name: 'Max Muster', headline: 'Testmanager', email: 'm@x.de', phone: '+49 170 1234567', city: 'München',
  summaries: [{ id: 's1', label: 'Test', text: 'Erfahrener Testmanager.' }],
  experience: [
    { id: 'e1', title: 'Test Manager', company: 'ACME', place: 'München', from: '05/2021', to: 'heute', bullets: [{ id: 'b1', text: 'Leitung von 6 Personen' }, { id: 'b2', text: 'Teamplayer mit Jira' }] },
    { id: 'e2', title: 'Alt', company: 'Old', place: '', from: '2008', to: '2010', bullets: [{ id: 'b3', text: 'Aufgaben erledigt' }] },
  ],
  education: [{ id: 'd1', degree: 'M.Sc.', school: 'Uni', place: 'R', from: '2015', to: '2017', detail: '' }],
  skills: [{ id: 'k1', group: 'Tools', items: 'Jira, Python' }],
};
const v: CvVariant = { name: 'V', headline: '', summaryId: 's1', hidden: {} };

describe('cvToText', () => {
  it('Standard-Überschriften in Lesereihenfolge', () => {
    const t = cvToText(m, v);
    expect(t.indexOf('Kurzprofil')).toBeLessThan(t.indexOf('Berufserfahrung'));
    expect(t).toContain('• Leitung von 6 Personen');
    expect(t).toContain('Test Manager | ACME, München | 05/2021 – heute');
  });
  it('blendet Bausteine aus', () => {
    const t = cvToText(m, { ...v, hidden: { e2: true, b2: true } });
    expect(t).not.toContain('Alt | Old');
    expect(t).not.toContain('Teamplayer');
  });
  it('Dateiname', () => expect(fileBase(m)).toBe('Lebenslauf_Max_Muster'));
});

describe('checkCv', () => {
  it('erkennt Floskeln, fehlende Zahlen, gemischte Datumsformate', () => {
    const { findings } = checkCv(cvToText(m, v));
    const txt = findings.map((f) => f.text).join('\n');
    expect(txt).toContain('Floskeln');
    expect(txt).toContain('ohne Zahl'); // 2 von 3 ohne Zahl
    expect(txt).toContain('Datumsformate gemischt');
  });
  it('Keyword-Abgleich mit Anzeige', () => {
    const r = checkCv(cvToText(m, v), 'Wir suchen Jira, Python, ISTQB, ASPICE und SOME/IP Erfahrung.');
    expect(r.present).toEqual(expect.arrayContaining(['Jira', 'Python']));
    expect(r.missing).toEqual(expect.arrayContaining(['ISTQB', 'ASPICE', 'SOME/IP']));
  });
  it('„API“ im Fließtext von „Rapid“ wird nicht gefunden', () => {
    expect(checkCv('Rapid Prototyping', 'API gefordert').present).toEqual([]);
  });
});
