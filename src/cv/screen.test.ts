import { describe, expect, it } from 'vitest';
import { quoteFound, screenGrade, screenScore, verifyEvidence, type Requirement } from './screen';

const cv = 'Kurzprofil\nTestkoordinator mit 9 Jahren Erfahrung.\n• Koordination eines 8-köpfigen Teams für ein KI-Framework (Agentic AI).';
const req = (o: Partial<Requirement>): Requirement => ({ text: 'x', kind: 'muss', knockout: false, status: 'erfüllt', evidence: '', note: '', ...o });

describe('quoteFound', () => {
  it('findet wörtliche Zitate unabhängig von Groß/Klein, Leerraum, Anführungszeichen und Satzende', () => {
    expect(quoteFound(cv, '„Koordination eines 8-köpfigen  Teams“.')).toBe(true);
    expect(quoteFound(cv, 'testkoordinator mit 9 jahren … Agentic AI')).toBe(true);
    expect(quoteFound(cv, 'Leitung eines 8-köpfigen Teams')).toBe(false);
    expect(quoteFound(cv, '')).toBe(false);
  });
});

describe('verifyEvidence', () => {
  it('ohne wörtlichen Beleg gilt eine Anforderung als nicht erfüllt', () => {
    const r = verifyEvidence(cv, [req({ status: 'erfüllt', evidence: 'Projektleitung seit 2020' }), req({ status: 'teilweise', evidence: 'Agentic AI' }), req({ status: 'fehlt' })]);
    expect(r.map((x) => x.status)).toEqual(['fehlt', 'teilweise', 'fehlt']);
    expect(r[0].note).toContain('nicht wörtlich');
  });
});

describe('screenScore', () => {
  it('erfüllt 1, teilweise ½, fehlt 0; Muss zählt doppelt', () => {
    expect(screenScore([req({ status: 'erfüllt' }), req({ status: 'teilweise' }), req({ kind: 'kann', status: 'fehlt' })])).toEqual({ score: 60, verdict: 'Einladung möglich', knockouts: [] });
    expect(screenScore([req({}), req({ kind: 'kann' })]).verdict).toBe('Einladung wahrscheinlich');
  });
  it('fehlendes Ausschlusskriterium drückt unter 40', () => {
    expect(screenScore([req({}), req({}), req({ text: 'ISTQB Pflicht', knockout: true, status: 'fehlt' })])).toEqual({ score: 39, verdict: 'Einladung unwahrscheinlich', knockouts: ['ISTQB Pflicht'] });
  });
  it('ohne Anforderungen 0 Punkte', () => {
    expect(screenScore([]).score).toBe(0);
  });
});

describe('screenGrade (Logik wie Workday HiredScore)', () => {
  const muss = (status: Requirement['status']) => req({ status });
  const kann = (status: Requirement['status']) => req({ kind: 'kann', status });
  it('A: alle Muss, mehr als die Hälfte der Kann und Passung ab 70', () => {
    expect(screenGrade([muss('erfüllt'), muss('erfüllt'), kann('erfüllt'), kann('erfüllt'), kann('fehlt')], 80)).toBe('A');
  });
  it('B: alle Muss erfüllt, aber zu wenig Kann oder Passung unter 70', () => {
    expect(screenGrade([muss('erfüllt'), kann('fehlt'), kann('fehlt')], 80)).toBe('B');
    expect(screenGrade([muss('erfüllt'), kann('erfüllt')], 65)).toBe('B');
  });
  it('C: mehr als die Hälfte der Muss; D: sonst – „teilweise“ zählt nicht als erfüllt', () => {
    expect(screenGrade([muss('erfüllt'), muss('erfüllt'), muss('teilweise')], 70)).toBe('C');
    expect(screenGrade([muss('erfüllt'), muss('teilweise')], 70)).toBe('D');
  });
});
