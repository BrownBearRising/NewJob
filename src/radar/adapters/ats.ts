// Öffentliche Stellen-Feeds gängiger Bewerbermanagementsysteme (ATS).
// ⚠ Formate nach Herstellerdoku/Community-Beschreibung; in dieser Umgebung nicht live testbar (Netzwerk) → Lauf in GitHub Actions prüft.
import { decodeEntities, htmlToText } from '../text';
import type { Fetcher, Job } from '../types';

export type Ats = 'personio' | 'greenhouse' | 'lever' | 'ashby' | 'recruitee';
export const ATS_LIST: Ats[] = ['personio', 'greenhouse', 'lever', 'ashby', 'recruitee'];
const UA = 'NewJob-Radar/0.1 (persoenliche Nutzung)';
const base = (source: string, company: string, now: string): Pick<Job, 'id' | 'source' | 'company' | 'firstSeen'> => ({ id: '', source, company, firstSeen: now });

export const feedUrl = (ats: Ats, slug: string): string =>
  ({
    personio: `https://${slug}.jobs.personio.de/xml?language=de`,
    greenhouse: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
    lever: `https://api.lever.co/v0/postings/${slug}?mode=json`,
    ashby: `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
    recruitee: `https://${slug}.recruitee.com/api/offers/`,
  })[ats];

/** Erkennt ATS + Slug aus einer Karriereseiten-URL. */
export function detectFromUrl(url: string): { ats: Ats; slug: string } | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  const host = u.hostname.toLowerCase();
  const first = u.pathname.split('/').filter(Boolean)[0];
  let m: RegExpMatchArray | null;
  if ((m = host.match(/^([a-z0-9-]+)\.jobs\.personio\.(de|com)$/))) return { ats: 'personio', slug: m[1] };
  if (/(^|\.)greenhouse\.io$/.test(host) && first) return { ats: 'greenhouse', slug: first };
  if (host === 'jobs.lever.co' && first) return { ats: 'lever', slug: first };
  if (host === 'jobs.ashbyhq.com' && first) return { ats: 'ashby', slug: first };
  if ((m = host.match(/^([a-z0-9-]+)\.recruitee\.com$/))) return { ats: 'recruitee', slug: m[1] };
  return undefined;
}

const tag = (xml: string, name: string): string => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : '';
};

export function parsePersonio(xml: string, slug: string, company: string, now = new Date().toISOString()): Job[] {
  const out: Job[] = [];
  for (const p of xml.match(/<position>[\s\S]*?<\/position>/g) ?? []) {
    const id = tag(p, 'id');
    const desc = (p.match(/<jobDescription>[\s\S]*?<\/jobDescription>/g) ?? []).map((d) => `${tag(d, 'name')}\n${htmlToText(tag(d, 'value'))}`).join('\n\n');
    out.push({
      ...base('personio', company, now),
      title: decodeEntities(tag(p, 'name')),
      location: tag(p, 'office'),
      remote: /remote|home\s?office/i.test(p),
      url: `https://${slug}.jobs.personio.de/job/${id}`,
      description: desc,
      fullText: true,
      publishedAt: tag(p, 'createdAt') ? new Date(tag(p, 'createdAt')).toISOString() : now,
    });
  }
  return out;
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const iso = (v: unknown, now: string) => (v && !isNaN(new Date(v as string | number).getTime()) ? new Date(v as string | number).toISOString() : now);

export function parseJson(ats: Exclude<Ats, 'personio'>, data: any, company: string, now = new Date().toISOString()): Job[] {
  switch (ats) {
    case 'greenhouse':
      return arr<any>(data?.jobs).map((j) => ({
        ...base('greenhouse', company, now), title: j.title ?? '', location: j.location?.name ?? '', remote: /remote/i.test(j.location?.name ?? ''),
        url: j.absolute_url, description: htmlToText(j.content ?? ''), fullText: true, publishedAt: iso(j.first_published ?? j.updated_at, now),
      }));
    case 'lever':
      return arr<any>(data).map((j) => ({
        ...base('lever', company, now), title: j.text ?? '', location: j.categories?.location ?? '', remote: /remote/i.test(`${j.workplaceType ?? ''} ${j.categories?.location ?? ''}`),
        url: j.hostedUrl, description: j.descriptionPlain ?? htmlToText(j.description ?? ''), fullText: true, publishedAt: iso(j.createdAt, now),
      }));
    case 'ashby':
      return arr<any>(data?.jobs).map((j) => ({
        ...base('ashby', company, now), title: j.title ?? '', location: j.location ?? '', remote: !!j.isRemote,
        url: j.jobUrl, description: j.descriptionPlain ?? htmlToText(j.descriptionHtml ?? ''), fullText: true, publishedAt: iso(j.publishedAt, now),
      }));
    case 'recruitee':
      return arr<any>(data?.offers).map((j) => ({
        ...base('recruitee', company, now), title: j.title ?? '', location: [j.city, j.country].filter(Boolean).join(', ') || j.location || '', remote: !!j.remote,
        url: j.careers_url, description: htmlToText(`${j.description ?? ''}\n${j.requirements ?? ''}`), fullText: true, publishedAt: iso(j.published_at ?? j.created_at, now),
      }));
  }
}

/** Holt Stellen; wirft bei HTTP-Fehler (404 = Slug falsch/kein ATS dieser Art). */
export async function fetchCompany(fetcher: Fetcher, ats: Ats, slug: string, company: string): Promise<Job[]> {
  const r = await fetcher(feedUrl(ats, slug), { headers: { 'User-Agent': UA, Accept: ats === 'personio' ? 'application/xml' : 'application/json' } });
  if (!r.ok) throw new Error(`${ats}/${slug}: HTTP ${r.status}`);
  if (ats === 'personio') {
    const xml = await r.text();
    if (!xml.includes('<workzag-jobs')) throw new Error(`${ats}/${slug}: kein Personio-Feed`);
    return parsePersonio(xml, slug, company);
  }
  return parseJson(ats, await r.json(), company);
}

/** Mögliche Slugs aus dem Firmennamen („Rohde & Schwarz“ → rohde-schwarz, rohdeschwarz, rohde). */
export function slugCandidates(name: string): string[] {
  const clean = name.toLowerCase().replace(/\b(gmbh|ag|se|kg|group|holding|deutschland|germany|technology|technologies|mobility)\b/g, ' ').replace(/&/g, ' ').replace(/[^a-z0-9äöüß ]+/g, ' ').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').trim().split(/\s+/).filter(Boolean);
  if (!clean.length) return [];
  return [...new Set([clean.join(''), clean.join('-'), clean[0]])];
}
