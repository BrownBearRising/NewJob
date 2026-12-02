import type { Fetcher, Job } from '../types';

// ⚠ Inoffiziell dokumentierte Schnittstelle (bundesAPI/jobsuche-api). Antwortformat nach Doku, in dieser Umgebung
// noch NICHT live verifiziert (Gateway lieferte HTTP 403). Fehler werden als Quellenstatus gemeldet, nie als Absturz.
const BASE = 'https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobs';
const UA = 'NewJob-Radar/0.1 (persoenliche Nutzung)';

interface BaItem {
  refnr: string;
  titel?: string;
  beruf?: string;
  arbeitgeber?: string;
  arbeitsort?: { ort?: string; plz?: string; region?: string; entfernung?: string };
  aktuelleVeroeffentlichungsdatum?: string;
  eintrittsdatum?: string;
  externeUrl?: string;
}

export function mapArbeitsagentur(i: BaItem, now = new Date().toISOString()): Job {
  const ort = [i.arbeitsort?.plz, i.arbeitsort?.ort].filter(Boolean).join(' ');
  return {
    id: '',
    source: 'arbeitsagentur',
    title: i.titel || i.beruf || '',
    company: i.arbeitgeber || '',
    location: ort,
    remote: false,
    url: i.externeUrl || `https://www.arbeitsagentur.de/jobsuche/jobdetail/${encodeURIComponent(i.refnr)}`,
    description: i.beruf ? `Beruf: ${i.beruf}` : '', // Volltext nur über Detail-Endpunkt (später, nur für Top-Treffer)
    publishedAt: i.aktuelleVeroeffentlichungsdatum ? new Date(i.aktuelleVeroeffentlichungsdatum).toISOString() : now,
    firstSeen: now,
  };
}

export async function fetchArbeitsagentur(
  fetcher: Fetcher,
  opts: { terms: string[]; city: string; radiusKm: number; maxAgeDays: number; size?: number },
): Promise<Job[]> {
  const out: Job[] = [];
  for (const was of opts.terms) {
    const q = new URLSearchParams({
      was,
      wo: opts.city,
      umkreis: String(opts.radiusKm),
      veroeffentlichtseit: String(Math.min(opts.maxAgeDays, 100)),
      size: String(opts.size ?? 50),
      page: '1',
    });
    const r = await fetcher(`${BASE}?${q}`, { headers: { 'X-API-Key': 'jobboerse-jobsuche', 'User-Agent': UA } });
    if (!r.ok) throw new Error(`Arbeitsagentur HTTP ${r.status}`);
    const j = (await r.json()) as { stellenangebote?: BaItem[] };
    out.push(...(j.stellenangebote ?? []).map((i) => mapArbeitsagentur(i)));
    await new Promise((res) => setTimeout(res, 1000));
  }
  return out;
}
