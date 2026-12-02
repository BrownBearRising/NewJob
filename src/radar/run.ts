// Ausführung (GitHub Actions): DATA_DIR enthält radar/config.json (optional), schreibt radar/inbox.json + radar/seen.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchArbeitnow } from './adapters/arbeitnow';
import { fetchArbeitsagentur } from './adapters/arbeitsagentur';
import { validateConfig, type RadarConfig } from './config';
import { rank } from './pipeline';
import type { Inbox, Job, SourceStatus } from './types';

const dir = process.env.DATA_DIR ?? '.';
const read = <T,>(p: string, fallback?: T): T => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : (fallback as T));

const cfg = read<RadarConfig>(join(dir, 'radar/config.json'), read<RadarConfig>(join(import.meta.dirname, '../../radar/config.default.json')));
const errs = validateConfig(cfg);
if (errs.length) {
  console.error('Ungültige Konfiguration:', errs);
  process.exit(1);
}

const sources: SourceStatus[] = [];
const all: Job[] = [];
async function run(name: string, fn: () => Promise<Job[]>) {
  try {
    const jobs = await fn();
    all.push(...jobs);
    sources.push({ name, ok: true, count: jobs.length });
  } catch (e) {
    sources.push({ name, ok: false, count: 0, error: (e as Error).message });
  }
}

if (cfg.sources.arbeitnow) await run('arbeitnow', () => fetchArbeitnow(fetch, cfg.scoring.maxAgeDays));
if (cfg.sources.arbeitsagentur) {
  const terms = [...new Set(cfg.roles.flatMap((r) => [r.title, ...r.synonyms.slice(0, 2)]))];
  await run('arbeitsagentur', () => fetchArbeitsagentur(fetch, { terms, city: cfg.location.city, radiusKm: cfg.location.radiusKm, maxAgeDays: cfg.scoring.maxAgeDays }));
}

const seenPath = join(dir, 'radar/seen.json');
const { jobs, seen } = rank(all, cfg, read<Record<string, string>>(seenPath, {}));
mkdirSync(join(dir, 'radar'), { recursive: true });
const inbox: Inbox = { generatedAt: new Date().toISOString(), sources, jobs };
writeFileSync(join(dir, 'radar/inbox.json'), JSON.stringify(inbox, null, 1));
writeFileSync(seenPath, JSON.stringify(seen));
console.log(sources.map((s) => `${s.name}: ${s.ok ? s.count : 'FEHLER ' + s.error}`).join('\n'));
console.log(`${jobs.length} Treffer, davon ${jobs.filter((j) => j.isNew).length} neu, Top: ${jobs.filter((j) => j.score! >= cfg.scoring.thresholds.top).length}`);
