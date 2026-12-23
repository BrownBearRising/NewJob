// Karriereportale großer Firmen: Workday (CXS-JSON), SmartRecruiters (Posting-API), Karriereseiten mit Sitemap + JSON-LD JobPosting.
// ⚠ Öffentliche, aber nicht offiziell dokumentierte Schnittstellen (Workday) bzw. nur bei Freischaltung (SmartRecruiters). Fehler → Quellenstatus.
import { decodeEntities, htmlToText, norm } from '../text';
import type { Fetcher, Job } from '../types';

export type Feed =
  | { type: 'workday'; host: string; tenant: string; site: string }
  | { type: 'smartrecruiters'; id: string }
  | { type: 'sitemap'; url: string; include?: string };

const UA = 'NewJob-Radar/0.1 (persoenliche Nutzung)';
const base = (source: string, company: string, now: string) => ({ id: '', source, company, firstSeen: now });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** „Posted 3 Days Ago“, „Posted Today“, „Posted 30+ Days Ago“, „vor 3 Tagen“ → ISO. */
export function workdayPostedOn(s: string | undefined, now = new Date()): string {
  const d = new Date(now);
  const t = (s ?? '').toLowerCase();
  const n = t.match(/(\d+)\+?\s*(days?|tag)/);
  if (/yesterday|gestern/.test(t)) d.setDate(d.getDate() - 1);
  else if (n) d.setDate(d.getDate() - Number(n[1]));
  return d.toISOString();
}

export async function fetchWorkday(fetcher: Fetcher, f: Extract<Feed, { type: 'workday' }>, company: string, terms: string[], opts: { maxDetails?: number; textCache?: Record<string, string> } = {}): Promise<Job[]> {
  const api = `https://${f.host}/wday/cxs/${f.tenant}/${f.site}`;
  const now = new Date().toISOString();
  const seen = new Map<string, { title: string; externalPath: string; locationsText?: string; postedOn?: string }>();
  for (const searchText of terms) {
    const req = () => fetcher(`${api}/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText }),
    });
    let r = await req();
    for (let attempt = 1; r.status === 429 && attempt <= 2; attempt++) {
      await pause(5000 * attempt); // Ratenbegrenzung: warten und erneut
      r = await req();
    }
    if (!r.ok) throw new Error(`workday/${f.tenant}: HTTP ${r.status}`);
    const j = (await r.json()) as { jobPostings?: { title: string; externalPath: string; locationsText?: string; postedOn?: string }[] };
    for (const p of j.jobPostings ?? []) if (p.externalPath) seen.set(p.externalPath, p);
    await pause(1500);
  }
  const out: Job[] = [];
  let details = 0;
  for (const p of seen.values()) {
    const job: Job = {
      ...base('workday', company, now), title: p.title, location: p.locationsText ?? '', remote: /remote/i.test(p.locationsText ?? ''),
      url: `https://${f.host}/${f.site}${p.externalPath}`, description: '', publishedAt: workdayPostedOn(p.postedOn), ref: p.externalPath,
    };
    const ck = `workday:${f.tenant}:${p.externalPath}`;
    if (opts.textCache?.[ck]) {
      job.description = opts.textCache[ck];
      job.fullText = true;
    } else if (details < (opts.maxDetails ?? 15)) {
      try {
        const d = await fetcher(`${api}${p.externalPath}`, { headers: { Accept: 'application/json', 'User-Agent': UA } });
        if (d.ok) {
          const info = ((await d.json()) as { jobPostingInfo?: { jobDescription?: string; location?: string; startDate?: string; externalUrl?: string } }).jobPostingInfo;
          if (info?.jobDescription) {
            job.description = htmlToText(info.jobDescription);
            job.fullText = true;
            if (opts.textCache) opts.textCache[ck] = job.description;
          }
          if (info?.location) job.location = info.location;
          if (info?.startDate) job.publishedAt = new Date(info.startDate).toISOString();
          if (info?.externalUrl) job.url = info.externalUrl;
        }
        details++;
        await pause(1000);
      } catch {
        /* ohne Volltext weiter */
      }
    }
    out.push(job);
  }
  return out;
}

export async function fetchSmartRecruiters(fetcher: Fetcher, f: Extract<Feed, { type: 'smartrecruiters' }>, company: string, terms: string[], opts: { maxDetails?: number; textCache?: Record<string, string> } = {}): Promise<Job[]> {
  const api = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(f.id)}/postings`;
  const now = new Date().toISOString();
  const all = new Map<string, any>();
  for (const q of terms) {
    const r = await fetcher(`${api}?${new URLSearchParams({ q, country: 'de', limit: '100' })}`, { headers: { Accept: 'application/json', 'User-Agent': UA } });
    if (!r.ok) throw new Error(`smartrecruiters/${f.id}: HTTP ${r.status}`);
    for (const p of ((await r.json()) as { content?: any[] }).content ?? []) all.set(p.id, p);
    await pause(400);
  }
  const out: Job[] = [];
  let details = 0;
  for (const p of all.values()) {
    const loc = [p.location?.city, p.location?.region].filter(Boolean).join(', ');
    const job: Job = {
      ...base('smartrecruiters', company, now), title: p.name ?? '', location: loc, remote: !!p.location?.remote,
      url: `https://jobs.smartrecruiters.com/${f.id}/${p.id}`, description: '', publishedAt: p.releasedDate ? new Date(p.releasedDate).toISOString() : now, ref: String(p.id),
    };
    const ck = `sr:${f.id}:${p.id}`;
    if (opts.textCache?.[ck]) {
      job.description = opts.textCache[ck];
      job.fullText = true;
    } else if (details < (opts.maxDetails ?? 15)) {
      try {
        const d = await fetcher(`${api}/${p.id}`, { headers: { Accept: 'application/json', 'User-Agent': UA } });
        if (d.ok) {
          const s = ((await d.json()) as { jobAd?: { sections?: Record<string, { title?: string; text?: string }> }; postingUrl?: string });
          const text = Object.values(s.jobAd?.sections ?? {}).map((x) => `${x.title ?? ''}\n${htmlToText(x.text ?? '')}`).join('\n\n').trim();
          if (text) {
            job.description = text;
            job.fullText = true;
            if (opts.textCache) opts.textCache[ck] = text;
          }
          if (s.postingUrl) job.url = s.postingUrl;
        }
        details++;
        await pause(300);
      } catch {
        /* ohne Volltext */
      }
    }
    out.push(job);
  }
  return out;
}

// ---------- Sitemap + JSON-LD ----------
export function sitemapUrls(xml: string): { pages: string[]; sitemaps: string[] } {
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decodeEntities(m[1]));
  const isIndex = /<sitemapindex/i.test(xml);
  return isIndex ? { pages: [], sitemaps: locs } : { pages: locs, sitemaps: [] };
}

/** Liest das erste schema.org/JobPosting aus JSON-LD-Blöcken einer HTML-Seite. */
export function parseJobPosting(html: string): { title: string; description: string; datePosted?: string; company?: string; location?: string; remote?: boolean } | undefined {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const stack: unknown[] = [data];
    while (stack.length) {
      const x = stack.pop() as Record<string, any> | unknown[] | null;
      if (!x || typeof x !== 'object') continue;
      if (Array.isArray(x)) {
        stack.push(...x);
        continue;
      }
      if (x['@graph']) stack.push(x['@graph']);
      const t = x['@type'];
      if (t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'))) {
        const locs = ([] as any[]).concat(x.jobLocation ?? []);
        const location = locs.map((l) => [l?.address?.postalCode, l?.address?.addressLocality].filter(Boolean).join(' ')).filter(Boolean).join('; ');
        return {
          title: decodeEntities(String(x.title ?? '')),
          description: htmlToText(String(x.description ?? '')),
          datePosted: x.datePosted,
          company: typeof x.hiringOrganization === 'object' ? x.hiringOrganization?.name : x.hiringOrganization,
          location,
          remote: x.jobLocationType === 'TELECOMMUTE',
        };
      }
    }
  }
  return undefined;
}

const meta = (html: string, key: string) => {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]*content=["']([^"']*)["']`, 'i')) ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name|itemprop)=["']${key}["']`, 'i'));
  return m ? decodeEntities(m[1]).trim() : undefined;
};

/**
 * Fallback für Karriereseiten ohne JSON-LD (z. B. SAP SuccessFactors Career Site Builder):
 * Titel aus og:title, Ort aus „jobGeoLocation“ bzw. Meta-Beschreibung, Text ab itemprop="description".
 * Nur Seiten mit Stellen-Merkmalen werden akzeptiert.
 */
export function parseCareerPage(html: string): ReturnType<typeof parseJobPosting> {
  const isJob = /itemprop=["']description["']|class=["']jobGeoLocation["']|Stellendetails|job ?details/i.test(html);
  const title = meta(html, 'og:title') ?? html.match(/itemprop=["']title["'][^>]*>([^<]+)/i)?.[1]?.trim();
  if (!isJob || !title) return undefined;
  let location = html.match(/class=["']jobGeoLocation["'][^>]*>([^<]+)/i)?.[1]?.trim() ?? '';
  const desc = meta(html, 'description') ?? '';
  if (!location && desc && desc.includes(title)) location = desc.slice(0, desc.indexOf(title)).trim();
  if (!location) location = desc.match(/Standort\s+([A-ZÄÖÜ][\wäöüß-]+)/)?.[1] ?? '';
  const i = html.search(/itemprop=["']description["']/i);
  let body = i >= 0 ? html.slice(i, i + 20000) : html.slice(html.search(/<body/i) || 0);
  const stop = body.search(/<footer|id=["']similar|class=["']applyOption|<\/main>/i);
  if (stop > 0) body = body.slice(0, stop);
  body = body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ');
  const dp = meta(html, 'datePosted');
  const date = dp && !isNaN(new Date(dp).getTime()) ? new Date(dp).toISOString() : undefined;
  return { title: decodeEntities(title), description: htmlToText(body.replace(/^[^>]*>/, '')).slice(0, 12000), datePosted: date, location, remote: /remote|home\s?office|mobil/i.test(location) };
}

/** Vorfilter auf URL-Ebene, damit nur passende Anzeigen geladen werden. */
export function urlMatches(url: string, keywords: string[]): boolean {
  const u = norm(decodeURIComponent(url).replace(/[-_/]+/g, ' '));
  return keywords.some((k) => u.includes(norm(k)));
}

export async function fetchSitemap(
  fetcher: Fetcher,
  f: Extract<Feed, { type: 'sitemap' }>,
  company: string,
  keywords: string[],
  cache: Record<string, Job | null>,
  opts: { maxNew?: number } = {},
): Promise<Job[]> {
  const get = async (u: string) => {
    const r = await fetcher(u, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`sitemap ${new URL(u).host}: HTTP ${r.status}`);
    return r.text();
  };
  let pages: string[] = [];
  const first = sitemapUrls(await get(f.url));
  pages.push(...first.pages);
  for (const sm of first.sitemaps.slice(0, 10)) {
    try {
      pages.push(...sitemapUrls(await get(sm)).pages);
    } catch {
      /* einzelne Teil-Sitemaps ignorieren */
    }
    await pause(300);
  }
  if (f.include) pages = pages.filter((p) => p.includes(f.include!));
  const candidates = pages.filter((p) => urlMatches(p, keywords));
  const now = new Date().toISOString();
  const out: Job[] = [];
  let fresh = 0;
  for (const url of candidates) {
    if (url in cache) {
      if (cache[url]) out.push(cache[url]!);
      continue;
    }
    if (fresh >= (opts.maxNew ?? 25)) continue;
    fresh++;
    try {
      const html = await get(url);
      const jp = parseJobPosting(html) ?? parseCareerPage(html);
      cache[url] = jp ? { ...base('karriereseite', jp.company || company, now), company, title: jp.title, location: jp.location ?? '', remote: !!jp.remote, url, description: jp.description, fullText: true, publishedAt: jp.datePosted ? new Date(jp.datePosted).toISOString() : now } : null;
      if (cache[url]) out.push(cache[url]!);
    } catch {
      /* später erneut */
    }
    await pause(500);
  }
  // Cache auf noch gelistete URLs begrenzen
  const live = new Set(pages);
  for (const k of Object.keys(cache)) if (!live.has(k)) delete cache[k];
  return out;
}

/** Suchbegriffe für Firmenportale: Titel und erstes Synonym jeder Zielrolle (deutsche Titel allein finden dort oft nichts). */
export function termsFromRoles(roles: { title: string; synonyms: string[] }[]): string[] {
  return [...new Set(roles.flatMap((r) => [r.title, ...r.synonyms.slice(0, 1)]))];
}
export const URL_KEYWORDS = ['test', 'valid', 'verif', 'integrat', 'projekt', 'project', 'program', 'qualit', 'hil', 'system', 'requirement', 'anforder'];
