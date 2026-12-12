// Abschlussbewertung Lebenslauf gegen Anzeige: Claude bewertet Anforderungen einzeln mit Zitat, die App rechnet die Punktzahl.
export type ReqStatus = 'erfüllt' | 'teilweise' | 'fehlt';
export interface Requirement { text: string; kind: 'muss' | 'kann'; knockout: boolean; status: ReqStatus; evidence: string; note: string }
export type Grade = 'A' | 'B' | 'C' | 'D';
export interface TitleFit { level: 'hoch' | 'mittel' | 'niedrig'; note: string }
export interface Screening { requirements: Requirement[]; titleFit: TitleFit; strengths: string[]; gaps: string[]; advice: string }
export interface ScreenResult extends Screening { score: number; grade: Grade; verdict: string; knockouts: string[]; at?: string; variant?: string; keywordPct?: number }

const norm = (s: string) => s.toLowerCase().replace(/[„“"'‚‘’»«]/g, '').replace(/\s+/g, ' ').trim().replace(/[.,;:!?]+$/, '');

/** Beleg muss wörtlich im Lebenslauf stehen; Teile um „…“ werden einzeln geprüft. */
export function quoteFound(cv: string, evidence: string): boolean {
  const c = norm(cv);
  const parts = evidence.split(/…|\.\.\./).map(norm).filter(Boolean);
  return parts.length > 0 && parts.every((p) => c.includes(p));
}

/** Ohne wörtlichen Beleg gilt eine Anforderung als nicht erfüllt. */
export const verifyEvidence = (cv: string, reqs: Requirement[]): Requirement[] =>
  reqs.map((r) => (r.status === 'fehlt' || quoteFound(cv, r.evidence) ? r : { ...r, status: 'fehlt' as const, note: `Beleg nicht wörtlich im Lebenslauf gefunden. ${r.note}`.trim() }));

const VALUE: Record<ReqStatus, number> = { erfüllt: 1, teilweise: 0.5, fehlt: 0 };
const KNOCKOUT_MAX = 39;

/** Feste Formel: erfüllt 1, teilweise ½, fehlt 0; Muss zählt doppelt; fehlendes Ausschlusskriterium → unter 40. */
export function screenScore(reqs: Requirement[]): { score: number; verdict: string; knockouts: string[] } {
  const w = (r: Requirement) => (r.kind === 'muss' ? 2 : 1);
  const total = reqs.reduce((a, r) => a + w(r), 0);
  const knockouts = reqs.filter((r) => r.knockout && r.status === 'fehlt').map((r) => r.text);
  let score = total ? Math.round((100 * reqs.reduce((a, r) => a + w(r) * VALUE[r.status], 0)) / total) : 0;
  if (knockouts.length) score = Math.min(score, KNOCKOUT_MAX);
  return { score, verdict: score >= 70 ? 'Einladung wahrscheinlich' : score >= 40 ? 'Einladung möglich' : 'Einladung unwahrscheinlich', knockouts };
}

/** Grad wie Workday HiredScore (Schwellen statt Gewichte): A = alle Muss + mehr als die Hälfte der Kann + Passung ab 70,
 *  B = alle Muss, C = mehr als die Hälfte der Muss, D = sonst. „teilweise“ zählt nicht als erfüllt. */
export function screenGrade(reqs: Requirement[], score: number): Grade {
  const met = (list: Requirement[]) => list.filter((r) => r.status === 'erfüllt').length;
  const muss = reqs.filter((r) => r.kind === 'muss');
  const kann = reqs.filter((r) => r.kind === 'kann');
  if (met(muss) === muss.length) return (!kann.length || met(kann) > kann.length / 2) && score >= 70 ? 'A' : 'B';
  return met(muss) > muss.length / 2 ? 'C' : 'D';
}
