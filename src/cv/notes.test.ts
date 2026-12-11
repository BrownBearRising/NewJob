import { describe, expect, it } from 'vitest';
import { emptyMaster, type MasterCv } from './model';
import { insertBullet, newNote, sinceMonth } from './notes';

const master = (): MasterCv => ({
  ...emptyMaster(),
  experience: [{ id: 'x1', title: 'Testmanager', company: 'Jetzt GmbH', place: '', from: '05/2021', to: 'heute', bullets: [{ id: 'b1', text: 'Alt' }] }],
  projects: [{ id: 'p1', title: 'HiL-Strategie', role: 'Lead', context: 'OEM', period: 'seit 2021', bullets: [] }],
});

describe('Notizen', () => {
  it('legt eine offene Notiz mit Datum an', () => {
    expect(newNote('  Neues Testkonzept  ', new Date('2026-12-11T10:00:00Z'))).toMatchObject({ text: 'Neues Testkonzept', createdAt: '2026-12-11', state: 'open' });
    expect(sinceMonth(new Date('2026-03-05'))).toBe('seit 03/2026');
  });

  it('hängt den Stichpunkt an Station oder Projekt an und meldet das Ziel', () => {
    const m = master();
    expect(insertBullet(m, { kind: 'existing', id: 'x1' }, 'Neu bei Station')).toBe('Jetzt GmbH');
    expect(insertBullet(m, { kind: 'existing', id: 'p1' }, 'Neu im Projekt')).toBe('HiL-Strategie');
    expect(m.experience[0].bullets.map((b) => b.text)).toEqual(['Alt', 'Neu bei Station']);
    expect(m.projects[0].bullets[0].text).toBe('Neu im Projekt');
    expect(new Set([...m.experience[0].bullets, ...m.projects[0].bullets].map((b) => b.id)).size).toBe(3);
  });

  it('legt bei Bedarf ein neues Projekt an', () => {
    const m = master();
    expect(insertBullet(m, { kind: 'new', title: 'Testautomatisierung', role: 'Koordinator', context: 'OEM', period: 'seit 12/2026' }, 'Aufbau …')).toBe('Testautomatisierung');
    expect(m.projects[1]).toMatchObject({ title: 'Testautomatisierung', role: 'Koordinator', period: 'seit 12/2026', bullets: [{ text: 'Aufbau …' }] });
  });

  it('unbekanntes Ziel ist ein Fehler', () => {
    expect(() => insertBullet(master(), { kind: 'existing', id: 'weg' }, 'x')).toThrow();
  });
});
