import { describe, expect, it } from 'vitest';
import { checkLetter, DEFAULT_TEMPLATE, fill, salutation, type Letter } from './letter';

const base: Letter = { company: 'ACME GmbH', role: 'Testmanager', contact: 'Frau Müller', address: 'ACME GmbH\nStraße 1\n80331 München', place: 'München', date: '2026-12-02', subject: DEFAULT_TEMPLATE.subject, body: DEFAULT_TEMPLATE.body, fields: {} };

describe('Anschreiben', () => {
  it('Anrede', () => {
    expect(salutation('Frau Müller')).toBe('Sehr geehrte Frau Müller,');
    expect(salutation('Herr Maier')).toBe('Sehr geehrter Herr Maier,');
    expect(salutation('')).toBe('Sehr geehrte Damen und Herren,');
  });
  it('füllt Platzhalter, meldet offene', () => {
    expect(fill('{{Stelle}} bei {{Firma}}', base)).toBe('Testmanager bei ACME GmbH');
    const f = checkLetter(base).map((x) => x.text).join('\n');
    expect(f).toContain('Offene Platzhalter: Einstieg, AktuelleTätigkeit, Belege, Firmenbezug');
  });
  it('vollständig → keine offenen Platzhalter, eine Seite', () => {
    const l = { ...base, fields: { Einstieg: 'Ihre Anzeige hat mich angesprochen.', AktuelleTätigkeit: 'Ich leite ein Testteam.', Belege: 'Jira, Python.', Firmenbezug: 'ACME GmbH baut spannende Testsysteme.' } };
    const f = checkLetter(l);
    expect(f.some((x) => x.text.includes('Offene Platzhalter'))).toBe(false);
    expect(f.find((x) => x.text.includes('Wörter'))?.severity).toBe('ok');
  });
  it('erkennt fremden Firmennamen (Kopierfehler)', () => {
    const l = { ...base, body: base.body + '\nIch freue mich auf Beispiel AG.' };
    expect(checkLetter(l, ['Beispiel AG', 'ACME GmbH']).map((x) => x.text).join()).toContain('Beispiel AG');
  });
  it('Floskel-Einstieg', () => {
    expect(checkLetter({ ...base, body: 'Hiermit bewerbe ich mich als …' }).map((x) => x.text).join()).toContain('Standardfloskel');
  });
});
