import { describe, expect, it } from 'vitest';
import defaults from '../../radar/config.default.json';
import type { RadarConfig } from './config';
import { asciiHeader, pushTopHits } from './notify';
import { evaluate, isIntermediary } from './pipeline';
import type { Job } from './types';

const cfg = structuredClone(defaults) as unknown as RadarConfig;
const NOW = Date.parse('2026-12-02T08:00:00Z');
const mk = (o: Partial<Job>): Job => ({ id: 'x', source: 't', title: 'Testmanager (m/w/d)', company: 'ACME GmbH', location: 'München', remote: false, url: 'https://e/1', description: 'Jira Python', publishedAt: '2026-12-01T08:00:00Z', firstSeen: '', ...o });

describe('Flags', () => {
  it('Vermittler erkennen', () => {
    for (const c of ['Hays Professional Solutions GmbH', 'Brunel GmbH NL München', 'joyIT Recruiting GmbH', 'ALTEN Consulting Services']) expect(isIntermediary(c)).toBe(true);
    for (const c of ['Siemens AG', 'Hensoldt', 'Alternative Energie GmbH']) expect(isIntermediary(c)).toBe(false);
  });
  it('Vermittler: markieren oder (Schalter) ausblenden', () => {
    const v = evaluate(mk({ company: 'Hays AG' }), cfg, NOW);
    expect(v.keep).toBe(true);
    expect(v.flags).toContain('Vermittler/Dienstleister');
    const c2 = structuredClone(cfg);
    c2.exclude.intermediaries = true;
    expect(evaluate(mk({ company: 'Hays AG' }), c2, NOW).drop).toBe('Vermittler/Dienstleister');
  });
  it('Dauerausschreibung: Hinweis + Malus', () => {
    const fresh = evaluate(mk({}), cfg, NOW);
    const old = evaluate(mk({ firstPublished: '2026-02-17T00:00:00Z' }), cfg, NOW);
    expect(old.flags?.[0]).toMatch(/Dauerausschreibung \(seit \d+ Tagen\)/);
    expect(old.score).toBe(fresh.score - 5);
  });
});

describe('Push', () => {
  it('nur neue Top-Treffer, max. pro Lauf, Header ASCII', async () => {
    const c = structuredClone(cfg);
    c.notify.ntfy = { enabled: true, topic: 'geheim-123', maxPerRun: 2 };
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => (calls.push({ url, init }), { ok: true, status: 200 })) as never;
    const jobs = [85, 90, 82, 50].map((s, i) => ({ ...mk({ id: String(i), title: 'Prüfingenieur' }), score: s, isNew: true }));
    jobs.push({ ...mk({ id: 'old' }), score: 95, isNew: false });
    const r = await pushTopHits(f, c, jobs);
    expect(r.sent).toBe(2);
    expect(calls).toHaveLength(3); // 2 Treffer + „weitere“
    expect(calls[0].url).toBe('https://ntfy.sh/geheim-123');
    expect((calls[0].init.headers as Record<string, string>).Title).toBe('85 | Pruefingenieur');
  });
  it('aus → nichts', async () => {
    expect((await pushTopHits(undefined as never, cfg, [])).sent).toBe(0);
  });
  it('asciiHeader', () => expect(asciiHeader('Größe ✓ ä')).toBe('Groesse  ae'));
});
