import { describe, expect, it } from 'vitest';
import { autoStartDue } from './client';

const H = 3600_000;
const NOW = Date.parse('2026-12-23T20:00:00Z');
const ago = (h: number) => NOW - h * H;

describe('autoStartDue', () => {
  it('startet erst, wenn der Radar-Stand älter als 3 Stunden ist', () => {
    expect(autoStartDue(new Date(ago(2.9)).toISOString(), 0, NOW)).toBe(false);
    expect(autoStartDue(new Date(ago(3.1)).toISOString(), 0, NOW)).toBe(true);
  });
  it('startet nicht erneut, solange der letzte automatische Start keine 3 Stunden her ist', () => {
    expect(autoStartDue(new Date(ago(8)).toISOString(), ago(0.1), NOW)).toBe(false);
    expect(autoStartDue(new Date(ago(8)).toISOString(), ago(3.1), NOW)).toBe(true);
  });
});
