import { norm } from '../radar/text';

export type Severity = 'ok' | 'warn' | 'info';
export interface Finding { severity: Severity; text: string }

/** Fachbegriffe, auf die Anzeigen häufig filtern (nur Abgleich – Eintrag in den CV nur, wenn es stimmt!). */
export const KEYWORDS = [
  'Teststrategie', 'Testmanagement', 'Testplanung', 'Testautomatisierung', 'Testfall', 'Systemtest', 'Integrationstest', 'Abnahmetest', 'Regressionstest',
  'Validierung', 'Verifikation', 'Traceability', 'Defect Management', 'Testmetriken', 'HiL', 'SiL', 'Hardware-in-the-Loop', 'SOME/IP', 'Automotive Ethernet',
  'CAN', 'Wireshark', 'CANoe', 'ecu.test', 'Codebeamer', 'Polarion', 'DOORS', 'Jira', 'Xray', 'TestRail', 'Python', 'Git', 'Docker', 'Linux', 'CI/CD', 'Jenkins',
  'Scrum', 'SAFe', 'Kanban', 'PMP', 'PRINCE2', 'IPMA', 'ISTQB', 'ASPICE', 'ISO 26262', 'V-Modell', 'Requirements Engineering', 'Anforderungsmanagement',
  'Risikomanagement', 'Stakeholder', 'Projektleitung', 'Projektkoordination', 'Budget', 'Reporting', 'Systemintegration', 'Systems Engineering', 'MBSE', 'SysML',
  'Release Management', 'Konfigurationsmanagement', 'Schnittstellen', 'API', 'Infotainment', 'Diagnose', 'KI',
];
const BUZZ = ['teamplayer', 'teamfähig', 'belastbar', 'flexibel', 'motiviert', 'dynamisch', 'engagiert', 'kommunikationsstark', 'hands-on'];

export const has = (hay: string, kw: string) => {
  const t = ` ${norm(hay)} `;
  const k = norm(kw);
  return k.length > 0 && (t.includes(` ${k} `) || (k.length <= 4 && new RegExp(`(^|[^A-Za-z0-9])${kw.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}($|[^A-Za-z0-9])`).test(hay)));
};

export function checkCv(text: string, jobText?: string): { findings: Finding[]; present: string[]; missing: string[] } {
  const f: Finding[] = [];
  const lines = text.split('\n');
  const bullets = lines.filter((l) => l.startsWith('• '));
  const words = text.split(/\s+/).filter(Boolean).length;

  f.push(words > 950 ? { severity: 'warn', text: `${words} Wörter – vermutlich mehr als 2 Seiten. Kürzen oder ältere Stationen ausblenden.` } : { severity: 'ok', text: `${words} Wörter – passt in 1–2 Seiten.` });

  const noNum = bullets.filter((b) => !/\d/.test(b));
  if (bullets.length) {
    const share = Math.round((noNum.length / bullets.length) * 100);
    f.push(share > 50
      ? { severity: 'warn', text: `${noNum.length} von ${bullets.length} Stichpunkten ohne Zahl oder messbares Ergebnis (z. B. Teamgröße, Zeit, Menge). Beispiel: „${noNum[0].slice(2, 70)}…“` }
      : { severity: 'ok', text: `${bullets.length - noNum.length} von ${bullets.length} Stichpunkten enthalten Zahlen.` });
  }

  const buzz = BUZZ.filter((b) => new RegExp(`(^|[^a-zäöüß])${b}($|[^a-zäöüß])`).test(text.toLowerCase()));
  if (buzz.length) f.push({ severity: 'warn', text: `Floskeln ohne Beleg: ${buzz.join(', ')} – besser durch konkrete Beispiele ersetzen.` });

  if (!/@/.test(text)) f.push({ severity: 'warn', text: 'Keine E-Mail-Adresse im Text.' });
  if (!/\d[\d\s/+()-]{6,}/.test(text.split('\n').slice(0, 4).join(' '))) f.push({ severity: 'info', text: 'Keine Telefonnummer im Kopf erkannt.' });

  const dates = text.match(/\b(\d{2}\/\d{4}|\d{4})\b/g) ?? [];
  const mixed = dates.some((d) => d.includes('/')) && dates.some((d) => !d.includes('/') && /^(19|20)\d\d$/.test(d));
  if (mixed) f.push({ severity: 'info', text: 'Datumsformate gemischt (MM/JJJJ und nur JJJJ). Einheitlich ist für Parser sicherer.' });

  for (const h of ['Kurzprofil', 'Berufserfahrung', 'Ausbildung']) if (!text.includes(h)) f.push({ severity: 'warn', text: `Standard-Überschrift „${h}“ fehlt.` });

  let present: string[] = [];
  let missing: string[] = [];
  if (jobText?.trim()) {
    const inJob = KEYWORDS.filter((k) => has(jobText, k));
    present = inJob.filter((k) => has(text, k));
    missing = inJob.filter((k) => !has(text, k));
    f.push(inJob.length
      ? { severity: missing.length > present.length ? 'warn' : 'ok', text: `Anzeige nennt ${inJob.length} bekannte Fachbegriffe; ${present.length} stehen im Lebenslauf.` }
      : { severity: 'info', text: 'In der Anzeige wurden keine bekannten Fachbegriffe erkannt.' });
  }
  return { findings: f, present, missing };
}
