import { ATS_LIST, detectFromUrl, fetchCompany, slugCandidates, type Ats } from './adapters/ats';
import type { WatchCompany } from './config';
import type { Fetcher, Job } from './types';

export interface CompanyEntry {
  ats?: Ats;
  slug?: string;
  checkedAt: string;
  note?: string;
}
export type CompanyCache = Record<string, CompanyEntry>;
const RECHECK_DAYS = 14;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Findet (und merkt sich) das ATS einer Firma: erst Karriere-URL, dann Raten über Slugs. Nichts gefunden → 14 Tage Ruhe. */
export async function resolveCompany(fetcher: Fetcher, w: WatchCompany, cache: CompanyCache, now = Date.now()): Promise<CompanyEntry> {
  const hit = cache[w.name];
  if (w.careerUrl) {
    const d = detectFromUrl(w.careerUrl);
    if (d) return (cache[w.name] = { ...d, checkedAt: new Date(now).toISOString() });
  }
  if (hit?.ats) return hit;
  if (hit && now - Date.parse(hit.checkedAt) < RECHECK_DAYS * 86400_000) return hit;
  for (const slug of slugCandidates(w.name)) {
    for (const ats of ATS_LIST) {
      try {
        await fetchCompany(fetcher, ats, slug, w.name); // Gültigkeit prüfen
        return (cache[w.name] = { ats, slug, checkedAt: new Date(now).toISOString() });
      } catch {
        /* nächster Kandidat */
      }
      await pause(300);
    }
  }
  return (cache[w.name] = { checkedAt: new Date(now).toISOString(), note: 'kein öffentlicher Feed gefunden' });
}

export async function fetchWatchlist(fetcher: Fetcher, watch: WatchCompany[], cache: CompanyCache): Promise<{ jobs: Job[]; found: number; errors: string[] }> {
  const jobs: Job[] = [];
  const errors: string[] = [];
  let found = 0;
  for (const w of watch) {
    const e = await resolveCompany(fetcher, w, cache);
    if (!e.ats || !e.slug) continue;
    try {
      jobs.push(...(await fetchCompany(fetcher, e.ats, e.slug, w.name)));
      found++;
    } catch (x) {
      errors.push((x as Error).message);
    }
    await pause(500);
  }
  return { jobs, found, errors };
}
