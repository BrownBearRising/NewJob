import { describe, expect, it } from 'vitest';
import { emptyMaster, type MasterCv } from './model';
import { experienceSince, markPlaceholder, mergeQuestions, numbersNotIn, placeholderQuestions, type CvQuestion } from './questions';

const master = (): MasterCv => ({
  ...emptyMaster(),
  experience: [
    { id: 'x1', title: 'Testmanager', company: 'Jetzt GmbH', place: '', from: '05/2021', to: 'heute', bullets: [{ id: 'b1', text: 'Abstimmung mit [c: Anzahl Fachbereiche] Fachbereichen im agilen Umfeld [k: agil – Sprints/Scrum?].' }, { id: 'b2', text: 'Führung eines 6-köpfigen Teams.' }] },
    { id: 'x2', title: 'Ingenieur', company: 'Vorher AG', place: '', from: '09/2017', to: '04/2021', bullets: [{ id: 'b3', text: 'HMI-Spezifikation erstellt.' }] },
    { id: 'x3', title: 'Hilfskraft', company: 'Uni', place: '', from: '2012', to: '2017', bullets: [] },
  ],
});

describe('placeholderQuestions', () => {
  it('macht aus jedem Platzhalter eine offene Frage am richtigen Stichpunkt', () => {
    const q = placeholderQuestions(master());
    expect(q.map((x) => [x.ownerId, x.bulletId, x.question, x.placeholder, x.state])).toEqual([
      ['x1', 'b1', 'Anzahl Fachbereiche', '[c: Anzahl Fachbereiche]', 'open'],
      ['x1', 'b1', 'agil – Sprints/Scrum?', '[k: agil – Sprints/Scrum?]', 'open'],
    ]);
  });
});

describe('mergeQuestions', () => {
  it('behält Antworten, ergänzt neue Platzhalter, entfernt Erledigtes und Fragen zu gelöschten Stichpunkten', () => {
    const m = master();
    const stored: CvQuestion[] = [
      { ...placeholderQuestions(m)[0], answer: '4', state: 'answered' },
      { key: 'b3:ki1', ownerId: 'x2', bulletId: 'b3', question: 'Wie viele Funktionen?', state: 'open' },
      { key: 'weg:ki1', ownerId: 'x2', bulletId: 'weg', question: 'Alt', state: 'open' },
    ];
    const merged = mergeQuestions(stored, m);
    expect(merged.find((q) => q.placeholder === '[c: Anzahl Fachbereiche]')?.answer).toBe('4');
    expect(merged.some((q) => q.placeholder?.startsWith('[k:'))).toBe(true);
    expect(merged.some((q) => q.key === 'b3:ki1')).toBe(true);
    expect(merged.some((q) => q.bulletId === 'weg')).toBe(false);

    m.experience[0].bullets[0].text = 'Abstimmung mit 4 Fachbereichen im agilen Umfeld [k: agil – Sprints/Scrum?].'; // [c] übernommen
    const after = mergeQuestions(merged.map((q) => (q.placeholder?.startsWith('[c:') ? { ...q, state: 'applied' } : q)), m);
    expect(after.some((q) => q.placeholder?.startsWith('[c:'))).toBe(false);
    // Übernommen, aber Platzhalter steht noch im Text → wieder offen
    const stuck = mergeQuestions(after.map((q) => (q.placeholder?.startsWith('[k:') ? { ...q, answer: 'ja', state: 'applied' } : q)), m);
    expect(stuck.find((q) => q.placeholder?.startsWith('[k:'))?.state).toBe('open');
  });
});

describe('numbersNotIn', () => {
  it('meldet Zahlen im Vorschlag, die weder im Stichpunkt noch in den Antworten stehen', () => {
    const source = 'Abstimmung mit [c: 2 oder 3?] Fachbereichen\n4';
    expect(numbersNotIn(source, 'Abstimmung mit 4 Fachbereichen; Aufwand −20 %')).toEqual(['20']);
    expect(numbersNotIn(source, 'Abstimmung mit 4 Fachbereichen')).toEqual([]);
    expect(numbersNotIn('Team 1.200 Testfälle', 'rund 1200 Testfälle, Precision und F1')).toEqual([]); // Schreibweise egal, F1 ist ein Name
  });
});

describe('experienceSince', () => {
  it('rechnet die Jahre ab der ersten Station, die 2018 oder später endete', () => {
    expect(experienceSince(master(), new Date('2026-12-11'))).toBe('Berufserfahrung seit 09/2017, also 9 Jahre');
    expect(experienceSince(emptyMaster(), new Date('2026-12-11'))).toBeNull();
  });
});

describe('markPlaceholder', () => {
  it('teilt den vollständigen Stichpunkt an dem Platzhalter, zu dem die Frage gehört', () => {
    const text = 'Spezifikation von Tests (Requirements Engineering [l: so aufnehmen?], Traceability [m: auch Xray?]).';
    expect(markPlaceholder(text, '[l: so aufnehmen?]')).toEqual(['Spezifikation von Tests (Requirements Engineering ', '[l: so aufnehmen?]', ', Traceability [m: auch Xray?]).']);
  });
  it('liefert den ganzen Text ohne Markierung, wenn es keinen Platzhalter gibt', () => {
    expect(markPlaceholder('Führung eines Teams.', undefined)).toEqual(['Führung eines Teams.', '', '']);
  });
});
