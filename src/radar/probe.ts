// Einmal-Prüfung (GitHub Actions): Welche Karriereportale großer Firmen sind öffentlich abfragbar?
// Schreibt radar/probe.json. Höflich: kleine Pausen, wenige Anfragen pro Firma.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseJobPosting, sitemapUrls, urlMatches, URL_KEYWORDS } from './adapters/enterprise';

const dir = process.env.DATA_DIR ?? '.';
const cand = JSON.parse(readFileSync(join(import.meta.dirname, '../../radar/probe-candidates.json'), 'utf8')) as Record<string, { sitemaps?: string[]; workday?: string[]; sites?: string[]; sr?: string[] }>;
const UA = 'NewJob-Radar/0.1 (persoenliche Nutzung)';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tryFetch = async (url: string, init: RequestInit = {}) => {
  try {
    return await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(15000) });
  } catch {
    return undefined;
  }
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const only = process.env.PROBE_ONLY?.split(',').map((x) => x.trim()).filter(Boolean);
const result: Record<string, unknown> = {};
for (const [name, c] of Object.entries(cand)) {
  if (only?.length && !only.includes(name)) continue;
  const r: Record<string, unknown> = {};
  // SmartRecruiters
  for (const id of c.sr ?? []) {
    const res = await tryFetch(`https://api.smartrecruiters.com/v1/companies/${id}/postings?country=de&limit=1`, { headers: { Accept: 'application/json' } });
    await pause(300);
    if (res?.ok) {
      const j = (await res.json()) as { totalFound?: number };
      if ((j.totalFound ?? 0) > 0) {
        r.smartrecruiters = { id, totalDE: j.totalFound };
        break;
      }
    }
  }
  // Workday
  wd: for (const t of c.workday ?? []) {
    for (const wdn of ['wd3', 'wd1', 'wd5', 'wd103', 'wd12']) {
      const host = `${t}.${wdn}.myworkdayjobs.com`;
      const root = await tryFetch(`https://${host}/`, { redirect: 'manual' });
      await pause(200);
      if (!root) continue;
      const sites = [...(c.sites ?? []), 'External', 'Careers', cap(t), `${cap(t)}_Careers`, `${cap(t)}Careers`, t];
      for (const site of [...new Set(sites)]) {
        const res = await tryFetch(`https://${host}/wday/cxs/${t}/${site}/jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ appliedFacets: {}, limit: 1, offset: 0, searchText: '' }) });
        await pause(250);
        if (res?.ok) {
          const j = (await res.json().catch(() => ({}))) as { total?: number };
          if ((j.total ?? 0) > 0) {
            r.workday = { host, tenant: t, site, total: j.total };
            break wd;
          }
        }
      }
    }
  }
  // Sitemap + JSON-LD
  for (const sm of c.sitemaps ?? []) {
    const res = await tryFetch(sm);
    await pause(300);
    if (!res?.ok) continue;
    const xml = await res.text();
    let { pages, sitemaps } = sitemapUrls(xml);
    for (const s of sitemaps.slice(0, 8)) {
      const x = await tryFetch(s);
      await pause(300);
      if (x?.ok) pages = pages.concat(sitemapUrls(await x.text()).pages);
    }
    const jobish = pages.filter((p) => /job|stelle|karriere|career|position|vacanc/i.test(p));
    const sample = jobish.find((p) => urlMatches(p, URL_KEYWORDS)) ?? jobish[0];
    let jsonld = false;
    let sampleTitle: string | undefined;
    if (sample) {
      const page = await tryFetch(sample);
      await pause(300);
      if (page?.ok) {
        const html = await page.text();
        if (process.env.PROBE_SAMPLES) {
          mkdirSync(join(dir, 'radar/probe-samples'), { recursive: true });
          writeFileSync(join(dir, 'radar/probe-samples', name.replace(/[^\w]+/g, '_') + '.html'), html.slice(0, 200_000));
        }
        const jp = parseJobPosting(html);
        jsonld = !!jp;
        sampleTitle = jp?.title;
      }
    }
    r.sitemap = { url: sm, pages: pages.length, jobUrls: jobish.length, matching: jobish.filter((p) => urlMatches(p, URL_KEYWORDS)).length, sample, jsonld, sampleTitle };
    if (jsonld) break;
  }
  result[name] = r;
  console.log(name, JSON.stringify(r));
}
mkdirSync(join(dir, 'radar'), { recursive: true });
writeFileSync(join(dir, only?.length ? 'radar/probe-partial.json' : 'radar/probe.json'), JSON.stringify({ at: new Date().toISOString(), result }, null, 1));
