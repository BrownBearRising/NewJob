import { describe, expect, it } from 'vitest';
import { analyze } from './themes';

const jobs = ['Wir suchen Testmanager mit Scrum, ISTQB und Budgetverantwortung. Jira.', 'Scrum, Risikomanagement, Python, SAP', 'Langjährige Erfahrung, Englisch'];

describe('analyze', () => {
  const cv = 'Kurzprofil mehrjährige Erfahrung. 09/2017 Bertrandt. User Stories. Eskalation von Risiken. Jira. Python. Englisch C2';
  const rows = Object.fromEntries(analyze(jobs, cv).map((r) => [r.theme.id, r]));
  it('zählt Vorkommen', () => expect(rows.agile.count).toBe(2));
  it('✓ wenn im CV', () => {
    expect(rows.tools.status).toBe('ok');
    expect(rows.python.status).toBe('ok');
  });
  it('Formulierung wenn nur verwandte Belege', () => {
    expect(rows.agile.status).toBe('wording'); // User Stories
    expect(rows.risk.status).toBe('wording'); // Eskalation von Risiken
    expect(rows.years.status).toBe('wording'); // Datum, aber keine Jahre genannt
  });
  it('echte Lücke ohne Belege', () => {
    expect(rows.istqb.status).toBe('gap');
    expect(rows.budget.status).toBe('gap');
    expect(rows.sap.status).toBe('gap');
  });
  it('nicht vorkommende Themen werden ausgelassen', () => expect(rows.aspice).toBeUndefined());
});
