// Master-CV (Bausteine) + Varianten pro Bewerbung. Alles wird verschlüsselt gespeichert (store.ts).
export interface Bullet { id: string; text: string }
export interface Experience { id: string; title: string; company: string; place: string; from: string; to: string; bullets: Bullet[] }
export interface Project { id: string; title: string; role: string; context: string; period: string; bullets: Bullet[] }
export interface Education { id: string; degree: string; school: string; place: string; from: string; to: string; detail: string }
export interface Summary { id: string; label: string; text: string }
export interface SkillGroup { id: string; group: string; items: string }
export interface Line { id: string; text: string }

export interface MasterCv {
  name: string;
  headline: string;
  email: string;
  phone: string;
  city: string;
  links: string;
  summaries: Summary[];
  experience: Experience[];
  projects: Project[];
  education: Education[];
  certs: Line[];
  skills: SkillGroup[];
  languages: Line[];
}
/** Variante = Auswahl aus dem Master: ausgeblendete Bausteine, eigener Titel, gewähltes Kurzprofil. */
export interface CvVariant {
  name: string;
  headline: string;
  summaryId: string;
  hidden: Record<string, boolean>;
  jobId?: string;
}

export const uid = () => crypto.randomUUID().slice(0, 8);

/** Eintrag i um eine Stelle nach oben (-1) oder unten (1) verschieben; am Rand bleibt alles, wie es ist. */
export function move<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list.slice();
  const out = list.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
export const emptyMaster = (): MasterCv => ({ name: '', headline: '', email: '', phone: '', city: '', links: '', summaries: [], experience: [], projects: [], education: [], certs: [], skills: [], languages: [] });

const period = (a: string, b: string) => [a, b].filter(Boolean).join(' – ');

/** Reiner Text in Lesereihenfolge, wie ihn ein Parser/ATS sieht. Standard-Überschriften. */
export function cvToText(m: MasterCv, v: CvVariant): string {
  const on = (id: string) => !v.hidden[id];
  const out: string[] = [];
  out.push(m.name, v.headline || m.headline, [m.email, m.phone, m.city, m.links].filter(Boolean).join(' | '), '');
  const sum = m.summaries.find((s) => s.id === v.summaryId) ?? m.summaries[0];
  if (sum?.text) out.push('Kurzprofil', sum.text, '');
  const skills = m.skills.filter((s) => on(s.id));
  if (skills.length) out.push('Kenntnisse', ...skills.map((s) => `${s.group}: ${s.items}`), '');
  const ex = m.experience.filter((e) => on(e.id));
  if (ex.length) {
    out.push('Berufserfahrung');
    for (const e of ex) {
      out.push(`${e.title} | ${[e.company, e.place].filter(Boolean).join(', ')} | ${period(e.from, e.to)}`);
      out.push(...e.bullets.filter((b) => on(b.id)).map((b) => `• ${b.text}`));
    }
    out.push('');
  }
  const pr = m.projects.filter((p) => on(p.id));
  if (pr.length) {
    out.push('Ausgewählte Projekte');
    for (const p of pr) {
      out.push(`${p.title} | ${[p.role, p.context].filter(Boolean).join(' | ')} | ${p.period}`);
      out.push(...p.bullets.filter((b) => on(b.id)).map((b) => `• ${b.text}`));
    }
    out.push('');
  }
  const ed = m.education.filter((e) => on(e.id));
  if (ed.length) {
    out.push('Ausbildung');
    for (const e of ed) out.push(`${e.degree} | ${[e.school, e.place].filter(Boolean).join(', ')} | ${period(e.from, e.to)}${e.detail ? ` | ${e.detail}` : ''}`);
    out.push('');
  }
  const ce = m.certs.filter((c) => on(c.id));
  if (ce.length) out.push('Zertifikate & Weiterbildung', ...ce.map((c) => c.text), '');
  const la = m.languages.filter((c) => on(c.id));
  if (la.length) out.push('Sprachen', la.map((l) => l.text).join(' | '));
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Dateiname-Empfehlung: Lebenslauf_Vorname_Nachname */
export const fileBase = (m: MasterCv) => 'Lebenslauf_' + m.name.trim().replace(/\s+/g, '_').replace(/[^\wÄÖÜäöüß_-]/g, '');
