import { describe, expect, it } from 'vitest';
import defaults from '../../radar/config.default.json';
import { parseWatchlist, validateConfig } from './config';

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

describe('parseWatchlist', () => {
  const feed = { type: 'workday', host: 'acme.wd3.myworkdayjobs.com', tenant: 'acme', site: 'External' } as const;
  it('behält feed bei unverändertem Namen', () => {
    expect(parseWatchlist('ACME\nBeta GmbH', [{ name: 'ACME', feed }])).toEqual([{ name: 'ACME', feed }, { name: 'Beta GmbH' }]);
  });
  it('URL kommt aus der Zeile, eine gelöschte URL entfällt', () => {
    const prev = [{ name: 'ACME', careerUrl: 'https://alt', feed }, { name: 'Beta', careerUrl: 'https://b' }];
    expect(parseWatchlist('ACME | https://neu\nBeta', prev)).toEqual([{ name: 'ACME', careerUrl: 'https://neu', feed }, { name: 'Beta' }]);
  });
  it('gelöschte Zeilen fallen weg, Groß-/Kleinschreibung egal', () => {
    expect(parseWatchlist('acme', [{ name: 'ACME', feed }, { name: 'Beta' }])).toEqual([{ name: 'acme', feed }]);
  });
});
