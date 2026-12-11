import { describe, expect, it } from 'vitest';
import { bulletsText, linesToBullets, linesToSkills, skillsText } from './review';

describe('Vorschlag aus „Claude fragen“ zurück in den Master', () => {
  const old = [{ id: 'b1', text: 'Alt eins' }, { id: 'b2', text: 'Alt zwei' }];

  it('Stichpunkte: eine Zeile je Punkt, IDs bleiben nach Position erhalten, Aufzählungszeichen und Leerzeilen fallen weg', () => {
    expect(bulletsText(old)).toBe('Alt eins\nAlt zwei');
    const b = linesToBullets('• Neu eins\n\n- Neu zwei\nNeu drei', old);
    expect(b.map((x) => x.text)).toEqual(['Neu eins', 'Neu zwei', 'Neu drei']);
    expect(b[0].id).toBe('b1');
    expect(b[1].id).toBe('b2');
    expect(b[2].id).toMatch(/^[0-9a-f]{8}$/);
  });

  it('Kenntnisse: „Gruppe: Einträge“ je Zeile, IDs nach Position', () => {
    const skills = [{ id: 's1', group: 'Test', items: 'HiL, SiL' }];
    expect(skillsText(skills)).toBe('Test: HiL, SiL');
    expect(linesToSkills('Test: HiL, SiL, Xray\nMethoden: ISTQB', skills)).toEqual([
      { id: 's1', group: 'Test', items: 'HiL, SiL, Xray' },
      { id: expect.any(String), group: 'Methoden', items: 'ISTQB' },
    ]);
  });
});
