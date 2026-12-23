import { describe, expect, it } from 'vitest';
import { goneMarked, isFresh, toTriage, type Triage } from './triage';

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
