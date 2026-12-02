// Ausführung (GitHub Actions): DATA_DIR enthält radar/config.json (optional), schreibt radar/inbox.json + radar/seen.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchArbeitnow } from './adapters/arbeitnow';
import { fetchArbeitsagentur, fetchArbeitsagenturDetail } from './adapters/arbeitsagentur';
import { applyAi, type AiCache } from './ai';
import { fetchWatchlist, type CompanyCache, type WatchCaches } from './companies';
import { termsFromRoles } from './adapters/enterprise';
import { validateConfig, type RadarConfig } from './config';
import { pushTopHits } from './notify';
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

const companiesPath = join(dir, 'radar/companies.json');
const companyCache = read<CompanyCache>(companiesPath, {});
if (cfg.sources.companyFeeds && cfg.watchlist.length) {
  try {
    const caches: WatchCaches = { text: read(join(dir, 'radar/portal-text-cache.json'), {}), sitemap: read(join(dir, 'radar/sitemap-cache.json'), {}) };
    const r = await fetchWatchlist(fetch, cfg.watchlist, companyCache, { terms: termsFromRoles(cfg.roles), caches });
    mkdirSync(join(dir, 'radar'), { recursive: true });
    writeFileSync(join(dir, 'radar/portal-text-cache.json'), JSON.stringify(caches.text));
    writeFileSync(join(dir, 'radar/sitemap-cache.json'), JSON.stringify(caches.sitemap));
    all.push(...r.jobs);
    sources.push({ name: 'firmen-feeds', ok: true, count: r.jobs.length, error: r.errors.length ? `${r.found} Firmen mit Feed, ${r.errors.length} Fehler: ${r.errors.slice(0, 3).join('; ')}` : `${r.found} Firmen mit Feed` });
  } catch (e) {
    sources.push({ name: 'firmen-feeds', ok: false, count: 0, error: (e as Error).message });
  }
  mkdirSync(join(dir, 'radar'), { recursive: true });
  writeFileSync(companiesPath, JSON.stringify(companyCache, null, 1));
}

const seenPath = join(dir, 'radar/seen.json');
const prevSeen = read<Record<string, string>>(seenPath, {});
let { jobs, seen, drops, samples } = rank(all, cfg, prevSeen);

// Zweite Stufe: Volltext der besten Arbeitsagentur-Treffer nachladen und neu bewerten
const DETAIL_MAX = 40;
const detailPath = join(dir, 'radar/details-cache.json');
const detailCache = read<Record<string, string>>(detailPath, {});
let fromCache = 0;
for (const j of all) {
  if (j.source === 'arbeitsagentur' && j.ref && !j.fullText && detailCache[j.ref]) {
    j.description = detailCache[j.ref];
    j.fullText = true;
    fromCache++;
  }
}
if (fromCache) ({ jobs, seen, drops, samples } = rank(all, cfg, prevSeen));
const todo = jobs.filter((j) => j.source === 'arbeitsagentur' && j.ref && !j.fullText).slice(0, DETAIL_MAX);
let enriched = 0;
for (const j of todo) {
  try {
    const text = await fetchArbeitsagenturDetail(fetch, j.ref!);
    if (text) {
      detailCache[j.ref!] = text;
      j.description = text;
      j.fullText = true;
      enriched++;
    }
  } catch {
    /* einzelne Fehler ignorieren */
  }
  await new Promise((res) => setTimeout(res, 800));
}
if (enriched) ({ jobs, seen, drops, samples } = rank(all, cfg, prevSeen));
console.log(`Volltext: ${fromCache} aus Cache, ${enriched}/${todo.length} neu geladen`);
// Cache auf aktuelle Anzeigen begrenzen
const liveRefs = new Set(all.map((j) => j.ref).filter(Boolean));
for (const k of Object.keys(detailCache)) if (!liveRefs.has(k)) delete detailCache[k];
// KI-Zweitbewertung (optional)
const aiPath = join(dir, 'radar/ai-cache.json');
const aiCache = read<AiCache>(aiPath, {});
const ai = await applyAi(fetch, process.env.ANTHROPIC_API_KEY, cfg, jobs, aiCache);
sources.push({ name: 'ki-bewertung', ok: !ai.note?.includes('Fehler'), count: ai.done, error: ai.note });
if (ai.done) jobs.sort((a, b) => (b.combined ?? b.score!) - (a.combined ?? a.score!));

const push = await pushTopHits(fetch, cfg, jobs);
if (cfg.notify.ntfy.enabled) sources.push({ name: 'push', ok: !push.error, count: push.sent, error: push.error });

mkdirSync(join(dir, 'radar'), { recursive: true });
writeFileSync(aiPath, JSON.stringify(aiCache));
writeFileSync(detailPath, JSON.stringify(detailCache));
const inbox: Inbox = { generatedAt: new Date().toISOString(), sources, drops, dropSamples: samples, jobs };
writeFileSync(join(dir, 'radar/inbox.json'), JSON.stringify(inbox, null, 1));
writeFileSync(seenPath, JSON.stringify(seen));
console.log(sources.map((s) => `${s.name}: ${s.ok ? s.count : 'FEHLER ' + s.error}`).join('\n'));
console.log(`${jobs.length} Treffer, davon ${jobs.filter((j) => j.isNew).length} neu, Top: ${jobs.filter((j) => j.score! >= cfg.scoring.thresholds.top).length}`);
