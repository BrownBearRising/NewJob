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

async function search(fetcher: Fetcher, params: Record<string, string>): Promise<{ items: BaItem[]; max: number }> {
  const r = await fetcher(`${BASE}?${new URLSearchParams(params)}`, { headers: { 'X-API-Key': 'jobboerse-jobsuche', 'User-Agent': UA } });
  if (!r.ok) throw new Error(`Arbeitsagentur HTTP ${r.status}`);
  const j = (await r.json()) as { ergebnisliste?: BaItem[]; maxErgebnisse?: number }; // ohne Treffer fehlt ergebnisliste
  return { items: j.ergebnisliste ?? [], max: j.maxErgebnisse ?? 0 };
}

/**
 * Sucht je Begriff; zusätzlich mit den offiziellen Filtern „ohne Zeitarbeit“ und „ohne private Vermittlung“.
 * Was im Filter-Ergebnis fehlt, ist laut Bundesagentur Zeitarbeit bzw. private Vermittlung (nur wenn alle Treffer auf eine Seite passen).
 */
export async function fetchArbeitsagentur(
  fetcher: Fetcher,
  opts: { terms: string[]; city: string; radiusKm: number; maxAgeDays: number; size?: number; delayMs?: number },
): Promise<Job[]> {
  const out: Job[] = [];
  const size = opts.size ?? 100;
  const pause = () => new Promise((res) => setTimeout(res, opts.delayMs ?? 700));
  for (const was of opts.terms) {
    const base = { angebotsart: '1', was, wo: opts.city, umkreis: String(opts.radiusKm), veroeffentlichtseit: String(Math.min(opts.maxAgeDays, 100)), size: String(size), page: '1' };
    const all = await search(fetcher, base);
    await pause();
    let za: Set<string> | undefined;
    let pav: Set<string> | undefined;
    if (all.items.length && all.max <= size) {
      const noZa = await search(fetcher, { ...base, zeitarbeit: 'false' });
      await pause();
      const noPav = await search(fetcher, { ...base, pav: 'false' });
      await pause();
      const a = new Set(noZa.items.map((i) => i.referenznummer));
      const b = new Set(noPav.items.map((i) => i.referenznummer));
      za = new Set(all.items.map((i) => i.referenznummer).filter((r) => !a.has(r)));
      pav = new Set(all.items.map((i) => i.referenznummer).filter((r) => !b.has(r)));
    }
    for (const i of all.items) {
      const j = mapArbeitsagentur(i);
      if (za?.has(i.referenznummer)) j.baZeitarbeit = true;
      if (pav?.has(i.referenznummer)) j.baPav = true;
      out.push(j);
    }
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
