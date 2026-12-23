// Synthetische Fixtures nach dokumentierter/üblicher Struktur (keine Live-Antworten).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSitemap, fetchSmartRecruiters, fetchWorkday, parseJobPosting, sitemapUrls, termsFromRoles, URL_KEYWORDS, urlMatches, workdayPostedOn } from './adapters/enterprise';
import { fetchWatchlist } from './companies';

const ok = (body: unknown, text?: string) => ({ ok: true, status: 200, json: async () => body, text: async () => text ?? JSON.stringify(body) }) as Response;

describe('Workday', () => {
  it('postedOn', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(workdayPostedOn('Posted Today', now).slice(0, 10)).toBe('2026-12-10');
    expect(workdayPostedOn('Posted Yesterday', now).slice(0, 10)).toBe('2026-12-09');
    expect(workdayPostedOn('Posted 3 Days Ago', now).slice(0, 10)).toBe('2026-12-07');
    expect(workdayPostedOn('Posted 30+ Days Ago', now).slice(0, 10)).toBe('2026-11-10');
  });
  it('Suche + Detail, Text-Cache', async () => {
    const calls: string[] = [];
    const f = (async (u: string) => {
      calls.push(u);
      if (u.endsWith('/jobs')) return ok({ total: 1, jobPostings: [{ title: 'Test Manager', externalPath: '/job/Munich/Test-Manager_R1', locationsText: 'Munich', postedOn: 'Posted Today' }] });
      return ok({ jobPostingInfo: { jobDescription: '<p>HiL Jira</p>', location: 'München', externalUrl: 'https://x/ext' } });
    }) as never;
    const cache: Record<string, string> = {};
    const [j] = await fetchWorkday(f, { type: 'workday', host: 'acme.wd3.myworkdayjobs.com', tenant: 'acme', site: 'External' }, 'ACME', ['Testmanager'], { textCache: cache });
    expect(j).toMatchObject({ title: 'Test Manager', location: 'München', description: 'HiL Jira', fullText: true, url: 'https://x/ext' });
    expect(calls[0]).toBe('https://acme.wd3.myworkdayjobs.com/wday/cxs/acme/External/jobs');
    const n = calls.length;
    await fetchWorkday(f, { type: 'workday', host: 'acme.wd3.myworkdayjobs.com', tenant: 'acme', site: 'External' }, 'ACME', ['Testmanager'], { textCache: cache });
    expect(calls.length).toBe(n + 1); // nur Suche, Detail aus Cache
  });
});

describe('SmartRecruiters', () => {
  it('Liste + Detail', async () => {
    const f = (async (u: string) =>
      u.includes('postings?') ? ok({ content: [{ id: '744', name: 'Testkoordinator', releasedDate: '2026-12-01T00:00:00Z', location: { city: 'München', region: 'BY' } }] })
      : ok({ jobAd: { sections: { jobDescription: { title: 'Aufgaben', text: '<p>Tests</p>' } } }, postingUrl: 'https://jobs.smartrecruiters.com/BoschGroup/744-x' })) as never;
    const [j] = await fetchSmartRecruiters(f, { type: 'smartrecruiters', id: 'BoschGroup' }, 'Bosch', ['Test']);
    expect(j).toMatchObject({ title: 'Testkoordinator', location: 'München, BY', fullText: true, url: 'https://jobs.smartrecruiters.com/BoschGroup/744-x' });
    expect(j.description).toContain('Tests');
  });
});

describe('Sitemap + JSON-LD', () => {
  const page = `<html><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":"JobPosting","title":"Systemtest Ingenieur (m/w/d)","description":"&lt;p&gt;HiL-Tests&lt;/p&gt;","datePosted":"2026-12-01","hiringOrganization":{"name":"ACME AG"},"jobLocation":{"address":{"addressLocality":"München","postalCode":"80331"}}}]}</script></html>`;
  it('parseJobPosting', () => {
    expect(parseJobPosting(page)).toMatchObject({ title: 'Systemtest Ingenieur (m/w/d)', description: 'HiL-Tests', company: 'ACME AG', location: '80331 München' });
    expect(parseJobPosting('<html></html>')).toBeUndefined();
  });
  it('sitemap index, Vorfilter, Cache', async () => {
    expect(sitemapUrls('<sitemapindex><sitemap><loc>https://a/s1.xml</loc></sitemap></sitemapindex>').sitemaps).toEqual(['https://a/s1.xml']);
    expect(urlMatches('https://a/job/Systemtest-Ingenieur/123', ['test'])).toBe(true);
    expect(urlMatches('https://a/job/Koch/124', ['test'])).toBe(false);
    const calls: string[] = [];
    const f = (async (u: string) => {
      calls.push(u);
      if (u.endsWith('sitemap.xml')) return ok(null, '<urlset><url><loc>https://a/job/Systemtest-Ingenieur/123</loc></url><url><loc>https://a/job/Koch/124</loc></url></urlset>');
      return ok(null, page);
    }) as never;
    const cache = {};
    const jobs = await fetchSitemap(f, { type: 'sitemap', url: 'https://a/sitemap.xml' }, 'ACME', ['test'], cache);
    expect(jobs).toHaveLength(1);
    expect(calls).not.toContain('https://a/job/Koch/124');
    const n = calls.length;
    await fetchSitemap(f, { type: 'sitemap', url: 'https://a/sitemap.xml' }, 'ACME', ['test'], cache);
    expect(calls.length).toBe(n + 1); // nur Sitemap, Seite aus Cache
  });
});

describe('Karriereseite ohne JSON-LD (SuccessFactors-Stil)', () => {
  it('liest Titel, Ort, Datum, Text', async () => {
    const { parseCareerPage } = await import('./adapters/enterprise');
    const html = `<html><head><title>Testmanager (m/w/d) Stellendetails | ACME</title><meta property="og:title" content="Testmanager (m/w/d)" /><meta name="description" content="München Testmanager (m/w/d), 80331" /><meta itemprop="datePosted" content="Sat Nov 14 02:00:00 UTC 2026"></head><body><span class="jobGeoLocation">München, DE, 80331</span><span itemprop="description"><p>HiL-Tests und Jira</p></span><footer>x</footer></body></html>`;
    expect(parseCareerPage(html)).toMatchObject({ title: 'Testmanager (m/w/d)', location: 'München, DE, 80331', datePosted: '2026-11-14T02:00:00.000Z' });
    expect(parseCareerPage(html)!.description).toContain('HiL-Tests');
    expect(parseCareerPage('<html><meta property="og:title" content="Pressemitteilung"></html>')).toBeUndefined();
  });
});

describe('Suchbegriffe für Firmenportale', () => {
  afterEach(() => vi.useRealTimers());
  const roles = Array.from({ length: 9 }, (_, i) => ({ title: `Rolle ${i + 1}`, synonyms: [`Role ${i + 1}`, `Weitere ${i + 1}`] }));

  it('enthält Titel und erstes Synonym jeder Rolle, auch der letzten', () => {
    const terms = termsFromRoles(roles);
    expect(terms).toHaveLength(18);
    expect(terms).toContain('Rolle 9');
    expect(terms).toContain('Role 9');
  });
  it('fragt Workday wegen der Ratenbegrenzung höchstens 8-mal, SmartRecruiters mit allen Begriffen', async () => {
    vi.useFakeTimers();
    const calls = { workday: 0, smartrecruiters: 0 };
    const f = (async (u: string) => {
      calls[u.includes('smartrecruiters') ? 'smartrecruiters' : 'workday']++;
      return ok({ jobPostings: [], content: [] });
    }) as never;
    const run = fetchWatchlist(f, [
      { name: 'ACME', feed: { type: 'workday', host: 'acme.wd3.myworkdayjobs.com', tenant: 'acme', site: 'External' } },
      { name: 'Muster', feed: { type: 'smartrecruiters', id: 'Muster' } },
    ], {}, { terms: termsFromRoles(roles) });
    await vi.runAllTimersAsync();
    expect((await run).errors).toEqual([]);
    expect(calls).toEqual({ workday: 8, smartrecruiters: 18 });
  });
  it('lädt auch Anzeigen für Anforderungsmanagement von Karriereseiten', () => {
    expect(urlMatches('https://a/job/M%C3%BCnchen-Requirements-Engineer-%28mwd%29/1', URL_KEYWORDS)).toBe(true);
    expect(urlMatches('https://a/job/Anforderungsmanager-mwd/2', URL_KEYWORDS)).toBe(true);
    expect(urlMatches('https://a/job/Koch-Kantine/3', URL_KEYWORDS)).toBe(false);
  });
});
