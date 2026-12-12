import { describe, expect, it } from 'vitest';
import defaults from '../../radar/config.default.json';
import fixture from './fixtures/arbeitnow.json';
import { mapArbeitnow } from './adapters/arbeitnow';
import { mapArbeitsagentur } from './adapters/arbeitsagentur';
import baFixture from './fixtures/arbeitsagentur.json';
import baDetail from './fixtures/arbeitsagentur-detail.json';
import type { RadarConfig } from './config';
import { distanceKm } from './geo';
import { dedupe, evaluate, parseSalaryMax, rank, titleMatch } from './pipeline';
import { htmlToText } from './text';
import type { Job } from './types';

const cfg = defaults as unknown as RadarConfig;
const NOW = new Date('2026-12-02T08:00:00Z');
const mk = (o: Partial<Job>): Job => ({
  id: '', source: 't', title: 'IT-Projektleiter Systemintegration (m/w/d)', company: 'Siemens', location: 'München', remote: false,
  url: 'u', description: 'Scrum, Jira, CI/CD, ISTQB. Gehalt 80.000 €', publishedAt: '2026-12-01T08:00:00Z', firstSeen: '', ...o,
});

describe('text/geo', () => {
  it('HTML doppelt escaped → Text', () => expect(htmlToText('&lt;p&gt;Hallo &amp;amp; Welt&lt;/p&gt;')).toBe('Hallo & Welt'));
  it('Entfernungen', () => {
    expect(distanceKm('Munich, Bayern, Germany', 'München')).toBe(0);
    expect(distanceKm('85748 Garching', 'München')).toBeLessThan(20);
    expect(distanceKm('Stuttgart, Baden-Württemberg', 'München')).toBeGreaterThan(150);
    expect(distanceKm('Irgendwo', 'München')).toBeUndefined();
  });
  it('Gehalt', () => {
    expect(parseSalaryMax('ab 65.000 € bis 80.000 € p.a.')).toBe(80000);
    expect(parseSalaryMax('70k €')).toBe(70000);
    expect(parseSalaryMax('kein Gehalt')).toBeUndefined();
  });
});

describe('Titel-Matching', () => {
  it.each([
    ['Test Manager (m/w/d)', 'Testmanager'],
    ['Senior IT Project Manager', 'IT-Projektmanager'],
    ['Validierungsingenieur Medizintechnik', 'Validation Engineer'],
    ['Systems Engineer Integration', 'Systemintegrator'],
  ])('%s → %s', (t, role) => expect(titleMatch(t, cfg).role).toBe(role));
  it('Teilwort-Treffer vermeiden', () => {
    expect(titleMatch('Senior FSQA Manager', cfg).weight).toBe(0);
    expect(titleMatch('QA Manager', cfg).role).toBe('Testmanager');
  });
  it('Software Developer ≠ Zielrolle', () => expect(titleMatch('Software Developer – Erlang', cfg).weight).toBe(0));
});

describe('evaluate/rank', () => {
  it('Akronym „safe“ im Fließtext zählt nicht als SAFe', () => {
    const v = evaluate(mk({ description: 'a safe place to work' }), cfg, NOW.getTime());
    expect(v.reasons.join()).not.toContain('SAFe');
  });
  it('Top-Treffer: Zielfirma, München, frisch', () => {
    const v = evaluate(mk({}), { ...cfg, watchlist: [{ name: 'Siemens' }] }, NOW.getTime());
    expect(v.keep).toBe(true);
    expect(v.score).toBeGreaterThanOrEqual(cfg.scoring.thresholds.top);
    expect(v.reasons.join()).toContain('Zielfirma');
  });
  it.each([
    [{ title: 'Werkstudent IT-Projektmanagement' }, 'Ausschluss'],
    [{ location: 'Hamburg' }, 'km'],
    [{ location: 'Irgendwo im Nirgendwo' }, 'nicht im Radius'],
    [{ location: 'Stuttgart, Baden-Württemberg' }, 'km'],
    [{ company: 'Randstad Technik' }, 'Zeitarbeit'],
    [{ location: 'Amsterdam', remote: true }, 'Ausland'],
    [{ location: 'US - Remote', remote: true }, 'Ausland'],
    [{ location: 'Ontario - Remote', remote: true }, 'Ausland'],
    [{ location: 'Washington, DC', remote: true }, 'Ausland'],
    [{ location: 'Remote - AMER', remote: true }, 'Ausland'],
    [{ title: 'IT-Projektleiter Systemintegration (AMER)', location: 'Remote', remote: true }, 'Ausland'],
    [{ publishedAt: '2026-10-01T00:00:00Z' }, 'alt'],
    [{ title: 'Koch' , description: ''}, 'Zielrolle'],
  ])('verwirft %j', (o, why) => {
    const v = evaluate(mk(o as Partial<Job>), cfg, NOW.getTime());
    expect(v.keep).toBe(false);
    expect(v.drop).toContain(why);
  });
  it('Remote außerhalb des Radius bleibt', () => {
    expect(evaluate(mk({ location: 'Hamburg', remote: true }), cfg, NOW.getTime()).keep).toBe(true);
  });
  it('Region EMEA im Titel bleibt', () => {
    expect(evaluate(mk({ title: 'IT-Projektleiter Systemintegration (EMEA)', location: 'Remote', remote: true }), cfg, NOW.getTime()).keep).toBe(true);
  });
  it.each(['Remote - Germany', 'Remote (EMEA)', 'Deutschland'])('Remote in Deutschland/EMEA bleibt: %s', (location) => {
    expect(evaluate(mk({ location, remote: true }), cfg, NOW.getTime()).keep).toBe(true);
  });
  it('Dedupe + isNew/firstSeen', () => {
    const a = mk({ source: 'a', description: 'kurz' });
    const b = mk({ source: 'b', description: 'viel längere Beschreibung Scrum Jira' });
    expect(dedupe([a, b])).toHaveLength(1);
    const r1 = rank([a, b], cfg, {}, NOW.toISOString());
    expect(r1.jobs[0].isNew).toBe(true);
    const r2 = rank([mk({})], cfg, r1.seen, '2026-12-03T08:00:00Z');
    expect(r2.jobs[0].isNew).toBe(false);
    expect(r2.jobs[0].firstSeen).toBe(NOW.toISOString());
  });
});

describe('Adapter-Mapping', () => {
  it('Detail-Volltext verbessert Skill-Abgleich', () => {
    const j = mapArbeitsagentur((baFixture as any).ergebnisliste[0]);
    j.publishedAt = '2026-08-20T08:00:00Z';
    const now = Date.parse('2026-08-21T08:00:00Z');
    const before = evaluate(j, cfg, now).score;
    j.description = (baDetail as any).stellenangebotsBeschreibung + ' Scrum Jira ISTQB CI/CD';
    expect(evaluate(j, cfg, now).score).toBeGreaterThan(before);
    expect(j.ref).toBe('10001-1000276441-S');
  });
  it('Arbeitnow-Fixture (echte Antwort)', () => {
    const jobs = (fixture as { data: Parameters<typeof mapArbeitnow>[0][] }).data.map((j) => mapArbeitnow(j));
    expect(jobs).toHaveLength(6);
    expect(jobs.every((j) => j.title && j.url && !isNaN(Date.parse(j.publishedAt)))).toBe(true);
    expect(jobs[0].description).not.toMatch(/&lt;|<p>/);
  });
  it('Arbeitsagentur v6 (echte Antwort)', () => {
    const jobs = (baFixture as unknown as { ergebnisliste: Parameters<typeof mapArbeitsagentur>[0][] }).ergebnisliste.map((i) => mapArbeitsagentur(i));
    expect(jobs).toHaveLength(3);
    const j = jobs[0];
    expect(j.title).toContain('Testmanager');
    expect(j.location).toBe('81829 München');
    expect(j.distanceKm).toBe(9);
    expect(j.salaryMax).toBe(80000);
    expect(j.url).toContain('10001-1000276441-S');
    const v = evaluate(j, cfg, Date.parse('2026-08-20T08:00:00Z')); // kurz nach Veröffentlichung
    expect(v.reasons.join()).toContain('Ort 9 km');
  });
});
