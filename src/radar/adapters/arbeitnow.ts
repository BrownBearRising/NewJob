import { decodeEntities, htmlToText } from '../text';
import type { Fetcher, Job } from '../types';

interface AnJob {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  location: string;
  created_at: number;
}
const UA = 'NewJob-Radar/0.1 (persoenliche Nutzung)';

export function mapArbeitnow(j: AnJob, now = new Date().toISOString()): Job {
  return {
    id: '',
    source: 'arbeitnow',
    title: decodeEntities(j.title),
    company: decodeEntities(j.company_name),
    location: j.location || (j.remote ? 'Remote' : ''),
    remote: !!j.remote || /home\s?office|remote/i.test(j.location),
    url: j.url,
    description: htmlToText(j.description),
    publishedAt: new Date(j.created_at * 1000).toISOString(),
    firstSeen: now,
  };
}

/** Holt Seiten (300/Seite, nach Datum sortiert) bis Anzeigen älter als maxAgeDays. Keine Suchparameter → Filter folgt lokal. */
export async function fetchArbeitnow(fetcher: Fetcher, maxAgeDays: number, maxPages = 5): Promise<Job[]> {
  const out: Job[] = [];
  const cutoff = Date.now() - maxAgeDays * 86400_000;
  for (let p = 1; p <= maxPages; p++) {
    const r = await fetcher(`https://www.arbeitnow.com/api/job-board-api?page=${p}`, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`Arbeitnow HTTP ${r.status}`);
    const { data } = (await r.json()) as { data: AnJob[] };
    if (!data?.length) break;
    let old = 0;
    for (const j of data) {
      if (j.created_at * 1000 < cutoff) old++;
      else out.push(mapArbeitnow(j));
    }
    if (old === data.length) break;
    await new Promise((res) => setTimeout(res, 500));
  }
  return out;
}
