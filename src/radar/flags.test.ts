import { describe, expect, it } from 'vitest';
import defaults from '../../radar/config.default.json';
import { fetchArbeitsagentur } from './adapters/arbeitsagentur';
import { classify, employeeCount } from './companyType';
import type { RadarConfig } from './config';
import { asciiHeader, pushTopHits } from './notify';
import { evaluate } from './pipeline';
import type { Job } from './types';

const cfg = structuredClone(defaults) as unknown as RadarConfig;
const NOW = Date.parse('2026-12-02T08:00:00Z');
const mk = (o: Partial<Job>): Job => ({ id: 'x', source: 't', title: 'Testmanager (m/w/d)', company: 'ACME GmbH', location: 'München', remote: false, url: 'https://e/1', description: 'Jira Python', publishedAt: '2026-12-01T08:00:00Z', firstSeen: '', ...o });

describe('Firmentyp', () => {
  it.each([
    ['BMW AG', 'oem'], ['Siemens Mobility GmbH', 'oem'], ['Airbus Defence and Space GmbH', 'oem'],
    ['Robert Bosch GmbH', 'zulieferer'], ['ZF Friedrichshafen AG', 'zulieferer'], ['Continental Automotive Technologies GmbH', 'zulieferer'],
    ['Siemens AG', 'konzern'], ['Hensoldt Holding Germany GmbH', 'konzern'], ['Deutsche Telekom MMS GmbH', 'konzern'],
    ['Bertrandt Ingenieurbüro GmbH', 'dienstleister'], ['ALTEN Consulting Services GmbH', 'dienstleister'],
    ['Hays Professional Solutions GmbH', 'vermittler'], ['joyIT Recruiting GmbH', 'vermittler'],
    ['Randstad Deutschland', 'zeitarbeit'], ['ACME GmbH', 'sonstige'], ['Alternative Energie GmbH', 'sonstige'],
  ])('%s → %s', (c, cat) => expect(classify(c, '').cat).toBe(cat));
  it('Bundesagentur-Merkmal geht vor Liste, eigene Zuordnung geht vor allem', () => {
    expect(classify('Brunel GmbH', '', { baZeitarbeit: true })).toMatchObject({ cat: 'zeitarbeit', why: 'Bundesagentur: Zeitarbeit' });
    expect(classify('Karrierecoach München', '', { baPav: true }).cat).toBe('vermittler');
    expect(classify('Brunel GmbH', '', { baZeitarbeit: true, overrides: { Brunel: 'dienstleister' } }).cat).toBe('dienstleister');
  });
  it('Anzeigentext', () => {
    expect(classify('X GmbH', 'Für unseren Kunden, einen OEM, suchen wir').cat).toBe('vermittler');
    expect(classify('X GmbH', 'Im Rahmen der Arbeitnehmerüberlassung').cat).toBe('zeitarbeit');
    expect(classify('Y SE', 'Mit über 45.000 Mitarbeitenden weltweit').cat).toBe('konzern');
    expect(employeeCount('rund 1.200 Beschäftigte')).toBe(1200);
    expect(employeeCount('120,000 employees')).toBe(120000);
    expect(classify('Z GmbH', 'Wir sind 150 Mitarbeiter').cat).toBe('sonstige');
  });
  it('Bonus/Malus und Ausschluss im Score', () => {
    const base = evaluate(mk({ company: 'ACME GmbH' }), cfg, NOW);
    const oem = evaluate(mk({ company: 'BMW AG' }), cfg, NOW);
    const verm = evaluate(mk({ company: 'Hays AG' }), cfg, NOW);
    expect(oem.score).toBeGreaterThan(base.score);
    expect(verm.score).toBeLessThan(base.score);
    expect(oem.reasons.join()).toContain('OEM / Hersteller');
    expect(evaluate(mk({ company: 'Randstad' }), cfg, NOW).drop).toBe('Zeitarbeit');
    const c2 = structuredClone(cfg);
    c2.companies = { overrides: {}, bonus: {}, exclude: ['vermittler', 'dienstleister'] };
    expect(evaluate(mk({ company: 'Hays AG' }), c2, NOW).drop).toBe('Personalvermittlung');
  });
  it('Dauerausschreibung: Hinweis + Malus', () => {
    const fresh = evaluate(mk({}), cfg, NOW);
    const old = evaluate(mk({ firstPublished: '2026-02-17T00:00:00Z' }), cfg, NOW);
    expect(old.flags?.[0]).toMatch(/Dauerausschreibung \(seit \d+ Tagen\)/);
    expect(old.score).toBe(fresh.score - 5);
  });
});

describe('Bundesagentur: Zeitarbeit/pav über offizielle Filter', () => {
  it('markiert, was in gefilterten Ergebnissen fehlt', async () => {
    const item = (r: string, f: string) => ({ referenznummer: r, firma: f, stellenangebotsTitel: 'Testmanager' });
    const f = (async (url: string) => {
      const u = new URL(url);
      let items = [item('1', 'Direkt AG'), item('2', 'Zeit GmbH'), item('3', 'Vermittlung GmbH')];
      if (u.searchParams.get('zeitarbeit') === 'false') items = items.filter((i) => i.referenznummer !== '2');
      if (u.searchParams.get('pav') === 'false') items = items.filter((i) => i.referenznummer !== '3');
      return { ok: true, status: 200, json: async () => ({ ergebnisliste: items, maxErgebnisse: items.length }) };
    }) as never;
    const jobs = await fetchArbeitsagentur(f, { terms: ['Testmanager'], city: 'München', radiusKm: 50, maxAgeDays: 21, delayMs: 0 });
    expect(jobs.map((j) => [j.company, !!j.baZeitarbeit, !!j.baPav])).toEqual([['Direkt AG', false, false], ['Zeit GmbH', true, false], ['Vermittlung GmbH', false, true]]);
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
    expect(calls).toHaveLength(3);
    expect(calls[0].url).toBe('https://ntfy.sh/geheim-123');
    expect((calls[0].init.headers as Record<string, string>).Title).toBe('85 | Pruefingenieur');
  });
  it('aus → nichts', async () => {
    expect((await pushTopHits(undefined as never, cfg, [])).sent).toBe(0);
  });
  it('asciiHeader', () => expect(asciiHeader('Größe ✓ ä')).toBe('Groesse  ae'));
});
