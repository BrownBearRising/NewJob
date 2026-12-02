import type { Fetcher, Job } from '../types';

// Bundesagentur Jobsuche, inoffizielle öffentliche Schnittstelle (bundesAPI/jobsuche-api).
// Seit v6 liefert die Suche Gehaltsspanne, Homeoffice, Entfernung und Koordinaten. v4 antwortet inzwischen mit 403.
const BASE = 'https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v6/jobs';
const UA = 'NewJob-Radar/0.1 (persoenliche Nutzung)';

export interface BaItem {
  stellenangebotsTitel?: string;
  referenznummer: string;
  firma?: string;
  hauptberuf?: string;
  alleBerufe?: string[];
  stellenlokationen?: { adresse?: { plz?: string; ort?: string; region?: string; land?: string } }[];
  entfernung?: number;
  homeofficemoeglich?: boolean;
  gehaltsspanneVon?: number;
  gehaltsspanneBis?: number;
  veroeffentlichungszeitraum?: { von?: string };
  datumErsteVeroeffentlichung?: string;
  aenderungsdatum?: string;
  externeUrl?: string;
}

export function mapArbeitsagentur(i: BaItem, now = new Date().toISOString()): Job {
  const a = i.stellenlokationen?.[0]?.adresse;
  const pub = i.veroeffentlichungszeitraum?.von ?? i.datumErsteVeroeffentlichung ?? i.aenderungsdatum;
  const gv = i.gehaltsspanneVon;
  const gb = i.gehaltsspanneBis;
  return {
    id: '',
    source: 'arbeitsagentur',
    title: i.stellenangebotsTitel || i.hauptberuf || '',
    company: i.firma || '',
    location: [a?.plz, a?.ort].filter(Boolean).join(' '),
    remote: !!i.homeofficemoeglich,
    url: i.externeUrl || `https://www.arbeitsagentur.de/jobsuche/jobdetail/${encodeURIComponent(i.referenznummer)}`,
    // Volltext nur über den Detail-Endpunkt; für Titel/Skill-Abgleich reichen die Berufsangaben
    description: [i.hauptberuf, ...(i.alleBerufe ?? [])].filter(Boolean).join(', '),
    publishedAt: pub ? new Date(pub).toISOString() : now,
    firstSeen: now,
    ref: i.referenznummer,
    firstPublished: i.datumErsteVeroeffentlichung ? new Date(i.datumErsteVeroeffentlichung).toISOString() : undefined,
    distanceKm: i.entfernung,
    salaryMin: gv,
    salaryMax: gb,
    salaryText: gv || gb ? `${gv ?? '?'}–${gb ?? '?'} €` : undefined,
  };
}

export async function fetchArbeitsagentur(
  fetcher: Fetcher,
  opts: { terms: string[]; city: string; radiusKm: number; maxAgeDays: number; size?: number },
): Promise<Job[]> {
  const out: Job[] = [];
  for (const was of opts.terms) {
    const q = new URLSearchParams({
      angebotsart: '1',
      was,
      wo: opts.city,
      umkreis: String(opts.radiusKm),
      veroeffentlichtseit: String(Math.min(opts.maxAgeDays, 100)),
      size: String(opts.size ?? 100),
      page: '1',
    });
    const r = await fetcher(`${BASE}?${q}`, { headers: { 'X-API-Key': 'jobboerse-jobsuche', 'User-Agent': UA } });
    if (!r.ok) throw new Error(`Arbeitsagentur HTTP ${r.status}`);
    const j = (await r.json()) as { ergebnisliste?: BaItem[] }; // ohne Treffer fehlt das Feld
    out.push(...(j.ergebnisliste ?? []).map((i) => mapArbeitsagentur(i)));
    await new Promise((res) => setTimeout(res, 1000));
  }
  return out;
}

/** Volltext zu einer Anzeige (nur für die besten Treffer, um die Schnittstelle zu schonen). */
export async function fetchArbeitsagenturDetail(fetcher: Fetcher, ref: string): Promise<string | undefined> {
  const id = btoa(ref);
  const r = await fetcher(`https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobdetails/${id}`, {
    headers: { 'X-API-Key': 'jobboerse-jobsuche', 'User-Agent': UA },
  });
  if (!r.ok) return undefined;
  const j = (await r.json()) as { stellenangebotsBeschreibung?: string };
  return j.stellenangebotsBeschreibung?.trim() || undefined;
}
