import { describe, expect, it } from 'vitest';
import defaults from '../../radar/config.default.json';
import { validateConfig } from './config';

describe('radar config', () => {
  it('Standardkonfiguration ist gültig', () => {
    expect(validateConfig(defaults)).toEqual([]);
  });
  it('erkennt Fehler', () => {
    const bad = structuredClone(defaults) as any;
    bad.scoring.weights.title = 50;
    bad.scoring.thresholds = { show: 90, top: 70, push: 80 };
    bad.roles = [];
    const e = validateConfig(bad);
    expect(e).toEqual(expect.arrayContaining(['Mindestens eine Rolle', 'Gewichte müssen 100 ergeben', 'Schwellen: show ≤ top ≤ push']));
  });
});
