// ACHTUNG: Synthetische Fixtures nach der dokumentierten Struktur der Anbieter (keine Live-Antworten).
import { describe, expect, it } from 'vitest';
import { detectFromUrl, feedUrl, parseJson, parsePersonio, slugCandidates } from './adapters/ats';
import { resolveCompany, type CompanyCache } from './companies';

const PERSONIO = `<?xml version="1.0"?><workzag-jobs><position><id>123</id><office>München</office><name>IT Projektleiter (m/w/d)</name>
<jobDescriptions><jobDescription><name>Aufgaben</name><value><![CDATA[<p>Leitung von <b>Scrum</b>-Projekten</p>]]></value></jobDescription></jobDescriptions>
<createdAt>2026-12-01T08:00:00+00:00</createdAt></position></workzag-jobs>`;

describe('ATS-Parser', () => {
  it('Personio', () => {
    const [j] = parsePersonio(PERSONIO, 'acme', 'ACME');
    expect(j).toMatchObject({ title: 'IT Projektleiter (m/w/d)', location: 'München', url: 'https://acme.jobs.personio.de/job/123', company: 'ACME', fullText: true });
    expect(j.description).toContain('Scrum');
    expect(j.description).not.toContain('<p>');
  });
  it('Greenhouse / Lever / Ashby / Recruitee', () => {
    expect(parseJson('greenhouse', { jobs: [{ title: 'T', absolute_url: 'u', location: { name: 'Munich' }, content: '&lt;p&gt;Hi&lt;/p&gt;', updated_at: '2026-12-01T00:00:00Z' }] }, 'X')[0]).toMatchObject({ title: 'T', location: 'Munich', description: 'Hi' });
    expect(parseJson('lever', [{ text: 'T', hostedUrl: 'u', categories: { location: 'Munich' }, descriptionPlain: 'Hi', createdAt: 1796000000000 }], 'X')[0].location).toBe('Munich');
    expect(parseJson('ashby', { jobs: [{ title: 'T', jobUrl: 'u', location: 'Munich', isRemote: true, descriptionPlain: 'Hi', publishedAt: '2026-12-01' }] }, 'X')[0].remote).toBe(true);
    expect(parseJson('recruitee', { offers: [{ title: 'T', careers_url: 'u', city: 'München', country: 'Germany', description: '<p>Hi</p>' }] }, 'X')[0].location).toBe('München, Germany');
    expect(parseJson('lever', null, 'X')).toEqual([]);
  });
  it('URL-Erkennung', () => {
    expect(detectFromUrl('https://acme.jobs.personio.de/')).toEqual({ ats: 'personio', slug: 'acme' });
    expect(detectFromUrl('https://boards.greenhouse.io/acme/jobs/1')).toEqual({ ats: 'greenhouse', slug: 'acme' });
    expect(detectFromUrl('https://jobs.lever.co/acme')).toEqual({ ats: 'lever', slug: 'acme' });
    expect(detectFromUrl('https://example.com/karriere')).toBeUndefined();
    expect(feedUrl('lever', 'acme')).toBe('https://api.lever.co/v0/postings/acme?mode=json');
  });
  it('Slug-Kandidaten', () => {
    expect(slugCandidates('Rohde & Schwarz')).toEqual(['rohdeschwarz', 'rohde-schwarz', 'rohde']);
    expect(slugCandidates('Allianz Technology')).toContain('allianz');
  });
});

describe('Firmen-Entdeckung', () => {
  const ok = (body: unknown, text = false) => ({ ok: true, status: 200, json: async () => body, text: async () => String(body) }) as Response;
  const no = { ok: false, status: 404 } as Response;
  it('findet Lever-Feed über Slug und merkt ihn sich', async () => {
    const calls: string[] = [];
    const f = async (u: string) => (calls.push(u), u.includes('api.lever.co/v0/postings/celonis') ? ok([]) : no);
    const cache: CompanyCache = {};
    const e = await resolveCompany(f as never, { name: 'Celonis' }, cache);
    expect(e).toMatchObject({ ats: 'lever', slug: 'celonis' });
    const n = calls.length;
    await resolveCompany(f as never, { name: 'Celonis' }, cache); // aus Cache
    expect(calls.length).toBe(n);
  });
  it('nichts gefunden → Ruhezeit', async () => {
    const f = async () => no;
    const cache: CompanyCache = {};
    expect((await resolveCompany(f as never, { name: 'BMW Group' }, cache)).ats).toBeUndefined();
  }, 20000);
});
