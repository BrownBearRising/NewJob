// Radar-Konfiguration: alles änderbar (App-Editor schreibt radar/config.json ins private Daten-Repo).
export interface RoleCfg {
  title: string;
  synonyms: string[];
  weight: number; // 0–1, Gewicht im Titel-Score
}
export interface WatchCompany {
  name: string;
  careerUrl?: string;
  ats?: string; // (reserviert) wird sonst automatisch erkannt
  feed?: Feed; // Karriereportal großer Firmen (Workday, SmartRecruiters, Sitemap)
}
import type { CompanyPrefs } from './companyType';
import type { Feed } from './adapters/enterprise';

export interface RadarConfig {
  companies?: CompanyPrefs;
  version: 1;
  roles: RoleCfg[];
  skills: { must: string[]; nice: string[] };
  seniority: { min?: 'junior' | 'mid' | 'senior' | 'lead' };
  location: { city: string; radiusKm: number; remote: 'no' | 'hybrid' | 'full'; allowAbroad?: boolean };
  salary: { minEur: number; strict: boolean }; // strict=false: fehlende Angabe wird nicht bestraft
  exclude: { keywords: string[]; companies: string[]; staffing: boolean; intermediaries?: boolean };
  watchlist: WatchCompany[];
  sources: Record<string, boolean>;
  scoring: {
    weights: { title: number; skills: number; location: number; salary: number; freshness: number; watchlist: number };
    thresholds: { show: number; top: number; push: number };
    maxAgeDays: number;
    maxAgeDaysPortals?: number; // Karriereportale großer Firmen (Anzeigen laufen länger)
  };
  notify: { inApp: boolean; ntfy: { enabled: boolean; topic: string; server?: string; maxPerRun?: number }; email: { enabled: boolean } };
  ai: { enabled: boolean; topN: number; model?: string; profileNote?: string; weight?: number };
}

export function validateConfig(c: unknown): string[] {
  const errs: string[] = [];
  const x = c as Partial<RadarConfig>;
  if (!x || x.version !== 1) return ['version muss 1 sein'];
  if (!Array.isArray(x.roles) || !x.roles.length) errs.push('Mindestens eine Rolle');
  x.roles?.forEach((r, i) => {
    if (!r.title?.trim()) errs.push(`Rolle ${i + 1}: Titel fehlt`);
    if (!(r.weight >= 0 && r.weight <= 1)) errs.push(`Rolle ${i + 1}: Gewicht 0–1`);
  });
  if (!x.location?.city) errs.push('Ort fehlt');
  if (!(x.location!.radiusKm >= 0 && x.location!.radiusKm <= 200)) errs.push('Radius 0–200 km');
  if (!(x.salary!.minEur >= 0)) errs.push('Gehalt ungültig');
  const w = x.scoring?.weights;
  if (!w) errs.push('Gewichte fehlen');
  else if (Math.round(Object.values(w).reduce((a, b) => a + b, 0)) !== 100) errs.push('Gewichte müssen 100 ergeben');
  const t = x.scoring?.thresholds;
  if (t && !(t.show <= t.top && t.top <= t.push)) errs.push('Schwellen: show ≤ top ≤ push');
  return errs;
}

/** Zielfirmen aus dem Editor-Text: eine pro Zeile, optional „Name | Karriere-URL“.
 *  Felder, die der Text nicht zeigt (z. B. feed), bleiben bei gleichem Namen aus `prev` erhalten. */
export function parseWatchlist(text: string, prev: WatchCompany[]): WatchCompany[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, careerUrl] = l.split('|').map((x) => x.trim());
    const w: WatchCompany = { ...prev.find((p) => p.name.toLowerCase() === name.toLowerCase()), name };
    delete w.careerUrl;
    return careerUrl ? { ...w, careerUrl } : w;
  });
}
