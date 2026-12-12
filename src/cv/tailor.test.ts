import { describe, expect, it } from 'vitest';
import { emptyMaster, type MasterCv } from './model';
import { applyKeyword, jobVariant, masterOutline } from './tailor';

const m: MasterCv = {
  ...emptyMaster(),
  headline: 'Testmanager',
  summaries: [{ id: 's1', label: 'Test', text: 'Testprofil' }, { id: 's2', label: 'KI', text: 'KI-Profil' }],
  experience: [{ id: 'x1', title: 'Testkoordinator', company: 'Geheim GmbH', place: 'München', from: '05/2021', to: 'heute', bullets: [{ id: 'b1', text: 'HiL-Tests koordiniert' }] }],
  projects: [{ id: 'p1', title: 'KI-Framework', role: 'Koordinator', context: 'OEM', period: 'seit 2026', bullets: [{ id: 'b2', text: 'Agentische Workflows' }] }],
  skills: [{ id: 'k1', group: 'KI', items: 'MCP, Agentic AI' }],
};

describe('masterOutline', () => {
  it('liefert Teile mit IDs, aber ohne Firmennamen der Stationen', () => {
    const o = masterOutline(m);
    expect(o).toContain('[b1] HiL-Tests koordiniert');
    expect(o).toContain('[p1] Projekt: KI-Framework (Koordinator)');
    expect(o).toContain('[k1] KI: MCP, Agentic AI');
    expect(o).toContain('Testkoordinator (05/2021 – heute)');
    expect(o).not.toContain('Geheim');
  });
});

describe('jobVariant', () => {
  const base = { id: 'v1', name: 'Test & Validation', headline: 'Testmanager', summaryId: 's1', hidden: { b9: true } };
  it('kopiert die Basis, übernimmt Vorschlag und Ausblendungen und verknüpft die Stelle', () => {
    expect(jobVariant(m, base, { id: 'j1', company: 'IABG', title: '(Senior) Testmanager (m/w/d)' }, { summaryId: 's2', headline: 'Testmanager KI', hide: ['b1'] })).toEqual({
      name: 'IABG – (Senior) Testmanager', headline: 'Testmanager KI', summaryId: 's2', hidden: { b9: true, b1: true }, jobId: 'j1',
    });
  });
  it('ohne Vorschlag: Kopie der Basis', () => {
    expect(jobVariant(m, base, { id: 'j1', company: 'IABG', title: 'Testmanager' })).toMatchObject({ headline: 'Testmanager', summaryId: 's1', hidden: { b9: true } });
  });
});

describe('applyKeyword (Begriff in den Master übernehmen)', () => {
  it('hängt einen Begriff an die Kenntnisgruppe an – nicht doppelt', () => {
    const x = structuredClone(m);
    applyKeyword(x, { change: 'skill', targetId: 'k1', text: 'Scrum' });
    applyKeyword(x, { change: 'skill', targetId: 'k1', text: 'scrum' });
    expect(x.skills[0].items).toBe('MCP, Agentic AI, Scrum');
  });
  it('formuliert einen Stichpunkt um und behält seine ID', () => {
    const x = structuredClone(m);
    applyKeyword(x, { change: 'bullet', targetId: 'b2', text: 'Agentische Workflows und Testautomatisierung' });
    expect(x.projects[0].bullets[0]).toEqual({ id: 'b2', text: 'Agentische Workflows und Testautomatisierung' });
  });
});
