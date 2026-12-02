import { createHash } from 'node:crypto';
import type { RadarConfig } from './config';
import { distanceKm, isForeign } from './geo';
import { norm, squash } from './text';
import type { Job } from './types';

const STAFFING = ['adecco', 'randstad', 'manpower', 'persona service', 'orizon', 'tempton', 'gi group', 'amadeus fire', 'zeitarbeit', 'arbeitnehmerüberlassung', 'personaldienstleister', 'personaldienstleistung', 'dis ag', 'puro'];
// Personalvermittler und Engineering-/IT-Dienstleister (Arbeitnehmerüberlassung oder Projektgeschäft beim Kunden)
export const INTERMEDIARIES = ['hays', 'brunel', 'akkodis', 'alten', 'constaff', 'blu professionals', 'da vinci engineering', 'bertrandt', 'ferchau', 'gulp', 'etengo', 'solcom', 'michael page', 'robert half', 'experis', 'modis', 'amadeus fire', 'yacht', 'expleo', 'edag', 'iav', 'segula', 'assystem', 'capgemini engineering', 'emagine', 'freelancermap', 'westhouse', 'computer futures', 'progressive recruitment'];
const INTERMEDIARY_RE = /recruit|personalberatung|personalvermittlung|headhunt|executive search|personaldienst/i;
export const isIntermediary = (company: string) => INTERMEDIARY_RE.test(company) || INTERMEDIARIES.some((x) => ` ${norm(company)} `.includes(` ${norm(x)} `));
const LONG_RUNNING_DAYS = 90;

const REMOTE_RE = /\b(remote|home\s?office|mobiles arbeiten|work from home)\b/i;

export const jobId = (j: Pick<Job, 'company' | 'title' | 'location'>): string =>
  createHash('sha1').update(`${squash(j.company)}|${squash(j.title)}|${squash(j.location.split(',')[0] || '')}`).digest('hex').slice(0, 16);

export function dedupe(jobs: Job[]): Job[] {
  const m = new Map<string, Job>();
  for (const j of jobs) {
    j.id = jobId(j);
    const o = m.get(j.id);
    // Bevorzuge Eintrag mit längerer Beschreibung
    if (!o || j.description.length > o.description.length) m.set(j.id, j);
  }
  return [...m.values()];
}

/** Phrase muss auf Wortgrenzen stehen; zusammen-/auseinandergeschrieben gleichwertig („Test Manager“ = „Testmanager“), aber kein Teilwort („FSQA Manager“ ≠ „QA Manager“). */
const has = (hay: string, needle: string) => {
  const n = norm(needle);
  if (!n) return false;
  const words = norm(hay).split(' ');
  if (` ${words.join(' ')} `.includes(` ${n} `)) return true;
  const sq = squash(needle);
  for (let i = 0; i < words.length; i++)
    for (let k = 1; k <= 3 && i + k <= words.length; k++) if (words.slice(i, i + k).join('') === sq) return true;
  return false;
};

/** Kurze Akronyme (SAFe, PMP, CI/CD) groß-/kleinschreibungssensitiv, damit „safe“ im Fließtext nicht zählt. */
const hasSkill = (text: string, skill: string) => {
  if (/[A-Z]{2}/.test(skill) && skill.length <= 6) {
    const esc = skill.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
    return new RegExp(`(^|[^A-Za-z0-9])${esc}($|[^A-Za-z0-9])`).test(text);
  }
  return has(text, skill);
};

export function titleMatch(title: string, cfg: RadarConfig): { weight: number; role?: string } {
  let best = { weight: 0, role: undefined as string | undefined };
  for (const r of cfg.roles) {
    if ([r.title, ...r.synonyms].some((t) => has(title, t)) && r.weight > best.weight) best = { weight: r.weight, role: r.title };
  }
  return best;
}

export function parseSalaryMax(text: string): number | undefined {
  const nums = [...text.matchAll(/(\d{2,3})[.\s]?(\d{3})\s*(?:€|eur)/gi)].map((m) => Number(m[1] + m[2]));
  const k = [...text.matchAll(/(\d{2,3})\s?k\s*(?:€|eur)?/gi)].map((m) => Number(m[1]) * 1000);
  const all = [...nums, ...k].filter((n) => n >= 20000 && n <= 300000);
  return all.length ? Math.max(...all) : undefined;
}

export interface Verdict {
  keep: boolean;
  flags?: string[];
  drop?: string;
  score: number;
  reasons: string[];
  distanceKm?: number;
}

export function evaluate(j: Job, cfg: RadarConfig, now = Date.now()): Verdict {
  const text = `${j.title}\n${j.description}`;
  const reasons: string[] = [];
  const drop = (why: string): Verdict => ({ keep: false, drop: why, score: 0, reasons });

  // harte Filter
  const ageDays = (now - Date.parse(j.publishedAt)) / 86400_000;
  if (ageDays > cfg.scoring.maxAgeDays) return drop('zu alt');
  if (cfg.exclude.keywords.some((k) => has(j.title, k))) return drop('Ausschluss-Stichwort im Titel');
  if (cfg.exclude.companies.some((c) => has(j.company, c))) return drop('Firma ausgeschlossen');
  if (cfg.exclude.staffing && STAFFING.some((s) => has(j.company, s) || has(j.description.slice(0, 600), s))) return drop('Zeitarbeit');

  const flags: string[] = [];
  if (isIntermediary(j.company)) {
    if (cfg.exclude.intermediaries) return drop('Vermittler/Dienstleister');
    flags.push('Vermittler/Dienstleister');
  }
  const firstAge = j.firstPublished ? Math.floor((now - Date.parse(j.firstPublished)) / 86400_000) : undefined;
  if (firstAge !== undefined && firstAge > LONG_RUNNING_DAYS) flags.push(`Dauerausschreibung (seit ${firstAge} Tagen)`);

  const tm = titleMatch(j.title, cfg);
  const descTm = tm.weight === 0 ? titleMatch(j.description.slice(0, 400), cfg) : tm;
  if (tm.weight === 0 && descTm.weight === 0) return drop('keine Zielrolle');

  const remote = j.remote || REMOTE_RE.test(text);
  const dist = j.distanceKm ?? distanceKm(j.location, cfg.location.city);
  const remoteOk = cfg.location.remote !== 'no' && remote;
  if (dist !== undefined && dist > cfg.location.radiusKm && !remoteOk) return drop(`${dist} km entfernt`);
  if (dist === undefined && j.location && !remoteOk && !has(j.location, cfg.location.city) && j.source !== 'arbeitsagentur') {
    // Ort bekannt, aber außerhalb unseres Verzeichnisses → vermutlich weit weg
    return drop(`Ort „${j.location}“ nicht im Radius`);
  }

  if (!cfg.location.allowAbroad && isForeign(j.location)) return drop(`Ausland (${j.location})`);

  const must = cfg.skills.must.filter((s) => !hasSkill(text, s));
  if (must.length) return drop(`Muss-Skill fehlt: ${must[0]}`);

  const w = cfg.scoring.weights;
  let score = 0;
  const add = (label: string, weight: number, f: number) => {
    const pts = Math.round(weight * f);
    score += pts;
    if (pts) reasons.push(`${pts >= 0 ? '+' : ''}${pts} ${label}`);
  };

  add(tm.weight ? `Titel (${tm.role})` : `Rolle im Text (${descTm.role})`, w.title, tm.weight || descTm.weight * 0.5);

  const skillHits = [...cfg.skills.must, ...cfg.skills.nice].filter((s) => hasSkill(text, s));
  add(`Skills (${skillHits.slice(0, 4).join(', ') || '–'})`, w.skills, Math.min(1, skillHits.length / 4));

  if (dist !== undefined) add(`Ort ${dist} km`, w.location, dist <= cfg.location.radiusKm ? 1 - (dist / cfg.location.radiusKm) * 0.3 : 0);
  else if (remoteOk) add('Remote/Hybrid', w.location, 0.8);
  else add('Ort unklar', w.location, 0.4);

  const sal = j.salaryMax ?? j.salaryMin ?? parseSalaryMax(text);
  if (sal !== undefined) {
    if (sal < cfg.salary.minEur && cfg.salary.strict) return drop(`Gehalt ${sal} € < Minimum`);
    add(`Gehalt ${sal} €`, w.salary, sal >= cfg.salary.minEur ? 1 : 0);
  } else add('Gehalt unbekannt (neutral)', w.salary, 0.5);

  add(`Frische ${Math.max(0, Math.round(ageDays))} d`, w.freshness, Math.max(0, 1 - ageDays / cfg.scoring.maxAgeDays));
  if (cfg.watchlist.some((c) => has(j.company, c.name))) add('Zielfirma', w.watchlist, 1);
  if (firstAge !== undefined && firstAge > LONG_RUNNING_DAYS) {
    score -= 5;
    reasons.push('−5 Dauerausschreibung');
  }

  return { keep: score >= cfg.scoring.thresholds.show, drop: score < cfg.scoring.thresholds.show ? 'Score zu niedrig' : undefined, score, reasons, distanceKm: dist, flags };
}

export function rank(jobs: Job[], cfg: RadarConfig, seen: Record<string, string>, nowIso = new Date().toISOString()): { jobs: Job[]; seen: Record<string, string> } {
  const out: Job[] = [];
  const nextSeen = { ...seen };
  for (const j of dedupe(jobs)) {
    const v = evaluate(j, cfg, Date.parse(nowIso));
    if (!v.keep) continue;
    j.isNew = !seen[j.id];
    j.firstSeen = seen[j.id] ?? nowIso;
    nextSeen[j.id] = j.firstSeen;
    Object.assign(j, { score: v.score, reasons: v.reasons, distanceKm: v.distanceKm, flags: v.flags?.length ? v.flags : undefined });
    out.push(j);
  }
  out.sort((a, b) => (b.score! - a.score!) || b.publishedAt.localeCompare(a.publishedAt));
  return { jobs: out, seen: nextSeen };
}
