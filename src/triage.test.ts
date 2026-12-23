import { describe, expect, it } from 'vitest';
import { goneMarked, isFresh, toTriage, weekProgress, type Triage } from './triage';

const NOW = Date.parse('2026-12-23T20:00:00Z');
const job = { id: 'a', title: 'Testmanager', company: 'ACME', url: 'u', location: 'München', description: 'Volltext' };

describe('isFresh', () => {
  it('neu bis 7 Tage nach dem ersten Sehen, unabhängig vom letzten Radar-Lauf', () => {
    expect(isFresh('2026-12-17T20:00:00Z', undefined, NOW)).toBe(true);
    expect(isFresh('2026-12-15T20:00:00Z', undefined, NOW)).toBe(false);
  });
  it.each(['merken', 'verworfen', 'beworben'] as const)('bearbeitet (%s) ist nicht mehr neu', (state) => {
    expect(isFresh('2026-12-23T12:00:00Z', toTriage(job, state), NOW)).toBe(false);
  });
});

describe('toTriage', () => {
  it('speichert den Anzeigentext nur beim Merken', () => {
    expect(toTriage(job, 'merken').job?.description).toBe('Volltext');
    expect(toTriage(job, 'verworfen', 'Ort')).toEqual({ jobId: 'a', state: 'verworfen', reason: 'Ort', job: { title: 'Testmanager', company: 'ACME', url: 'u', location: 'München' } });
    expect(toTriage(job, 'beworben').job).not.toHaveProperty('description');
  });
});

describe('goneMarked', () => {
  it('liefert nur gemerkte Treffer, die nicht mehr in der Inbox stehen', () => {
    const t: Triage[] = [toTriage(job, 'merken'), toTriage({ ...job, id: 'b' }, 'merken'), toTriage({ ...job, id: 'c' }, 'verworfen'), { jobId: 'd', state: 'merken' }];
    expect(goneMarked(t, [{ id: 'b' }])).toEqual([job]);
  });
});

describe('weekProgress', () => {
  const at = (state: Triage['state'], ...d: [number, number, number, number]) => ({ ...toTriage(job, state), id: 'x', updatedAt: new Date(...d).getTime() });
  it('zählt ab Montag 0 Uhr: Merken und Bewerben als markiert, Verwerfen nicht', () => {
    const t = [at('merken', 2026, 11, 21, 0), at('merken', 2026, 11, 22, 9), at('beworben', 2026, 11, 23, 9), at('verworfen', 2026, 11, 23, 10), at('merken', 2026, 11, 20, 23)];
    expect(weekProgress(t, new Date(2026, 11, 23, 20))).toEqual({ marked: 3, applied: 1 });
  });
  it('Sonntag gehört noch zur laufenden Woche', () => {
    expect(weekProgress([at('merken', 2026, 11, 21, 8)], new Date(2026, 11, 27, 22))).toEqual({ marked: 1, applied: 0 });
  });
});
