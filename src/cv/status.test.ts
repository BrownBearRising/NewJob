import { describe, expect, it } from 'vitest';
import { emptyMaster, type MasterCv } from './model';
import { jobKeywords, masterStatus, wordingThemes } from './status';
import type { Job } from '../radar/types';

const b = (text: string) => ({ id: text.slice(0, 8), text });
const base = (): MasterCv => ({
  ...emptyMaster(),
  name: 'Test',
  experience: [
    { id: 'e1', title: 'Testmanager', company: 'Jetzt GmbH', place: '', from: '05/2021', to: 'heute', bullets: [b('Leitung eines 6-köpfigen Teams'), b('Rund 400 Testfälle pro Jahr spezifiziert')] },
    { id: 'e2', title: 'Ingenieur', company: 'Vorher AG', place: '', from: '09/2017', to: '04/2021', bullets: [b('HMI-Spezifikation erstellt'), b('Usability-Tests durchgeführt')] },
    { id: 'e3', title: 'Hilfskraft', company: 'Uni', place: '', from: '2012', to: '2017', bullets: [b('Tutorien gehalten')] },
  ],
  projects: [{ id: 'p1', title: 'HiL-Strategie', role: '', context: '', period: 'seit 2021', bullets: [b('3 Prüfstände koordiniert'), b('Teststrategie erstellt')] }],
  skills: [{ id: 's1', group: 'Tools', items: 'Wireshark, Codebeamer' }],
});
const check = (m: MasterCv, id: string, wording: string[] | null = []) => masterStatus(m, wording).find((c) => c.id === id)!;

describe('masterStatus', () => {
  it('verlangt 2 Stichpunkte mit Zahl je Station (Ende ab 2018) und je Projekt', () => {
    const c = check(base(), 'numbers');
    expect(c.ok).toBe(false);
    expect(c.open.join('\n')).toContain('Vorher AG: 0 von 2');
    expect(c.open.join('\n')).toContain('HiL-Strategie: 1 von 2');
    expect(c.open.join('\n')).not.toContain('Jetzt GmbH'); // erfüllt
    expect(c.open.join('\n')).not.toContain('Uni'); // endete vor 2018 → nur kürzen
  });

  it('findet Platzhalter; Ziffern im Platzhalter zählen nicht als Zahl', () => {
    const m = base();
    m.experience[1].bullets = [b('Abstimmung mit [c: Anzahl Fachbereiche] Fachbereichen'), b('Tests für [d: 2 oder 3?] Releases')];
    expect(check(m, 'placeholders').open).toEqual(['Vorher AG: [c: Anzahl Fachbereiche]', 'Vorher AG: [d: 2 oder 3?]']);
    expect(check(m, 'numbers').open.join('\n')).toContain('Vorher AG: 0 von 2');
  });

  it('Kennzahlen-Namen wie „F1“ zählen nicht als Zahl', () => {
    const m = base();
    m.projects[0].bullets[1] = b('Evaluation mit Precision, Recall und F1');
    expect(check(m, 'numbers').open.join('\n')).toContain('HiL-Strategie: 1 von 2');
  });

  it('Formulierung: offen, solange Themen da sind oder die Analyse fehlt', () => {
    expect(check(base(), 'wording', ['Mehrjährige Berufserfahrung'])).toMatchObject({ ok: false, open: ['Mehrjährige Berufserfahrung'] });
    expect(check(base(), 'wording', null).ok).toBe(false);
    expect(check(base(), 'wording', []).ok).toBe(true);
  });

  it('Kenntnisse müssen die Fachbegriffe aus den Stichpunkten abdecken', () => {
    const m = base();
    m.projects[0].bullets.push(b('Fehleranalyse mit Wireshark und CANoe; Reporting nach ISTQB'));
    m.certs = [{ id: 'c1', text: 'ISTQB Certified Tester' }];
    expect(check(m, 'skills').open).toEqual(['CANoe']); // Zertifikate zählen, allgemeine Begriffe (Reporting) nicht
    m.projects[0].bullets.push(b('Traceability in Codebeamer [m: auch Xray oder DOORS?]'));
    expect(check(m, 'skills').open).toEqual(['CANoe']); // Fragen in Platzhaltern sind keine Aussagen
  });

  it('offene Fragen oder Notizen verhindern den Abschluss', () => {
    expect(masterStatus(base(), [], ['Notiz: Neues Testkonzept']).find((c) => c.id === 'pending')).toMatchObject({ ok: false, open: ['Notiz: Neues Testkonzept'] });
    expect(check(base(), 'pending').ok).toBe(true);
  });

  it('alles erfüllt → alle Prüfungen ok', () => {
    const m = base();
    m.experience[1].bullets = [b('HMI-Spezifikation für 12 Funktionen'), b('Usability-Tests mit 30 Personen')];
    m.projects[0].bullets[1] = b('Teststrategie für 2 Baureihen erstellt');
    expect(masterStatus(m, []).every((c) => c.ok)).toBe(true);
  });
});

describe('jobKeywords', () => {
  const job = (description: string, score = 70): Job => ({ id: description, source: 't', title: 'Testmanager', company: 'X', location: '', remote: false, url: '', description, publishedAt: '', firstSeen: '', score, fullText: true });
  it('liefert die häufigsten Fachbegriffe aus passenden Anzeigen', () => {
    const jobs = [job('Jira und HiL'), job('HiL, Python'), job('HiL'), job('Docker', 10)];
    expect(jobKeywords(jobs, 2)).toEqual(['HiL', 'Jira']);
  });
});

describe('wordingThemes', () => {
  const job = (description: string, score = 70): Job => ({ id: description, source: 't', title: 'Testmanager', company: 'X', location: '', remote: false, url: '', description, publishedAt: '', firstSeen: '', score, fullText: true });

  it('liefert Formulierungs-Themen aus passenden Anzeigen und beachtet Overrides', () => {
    const m = base(); // „seit 2021“ belegt Erfahrung, aber keine „X Jahre“
    const jobs = [job('Mehrjährige Erfahrung im Testmanagement'), job('mehrjährig', 10)];
    expect(wordingThemes(m, jobs, {})).toEqual(['Mehrjährige Berufserfahrung']);
    expect(wordingThemes(m, jobs, { years: 'ignore' })).toEqual([]);
    expect(wordingThemes(m, [job('Mehrjährige Erfahrung', 10)], {})).toEqual([]); // unter Mindest-Score
  });
});
