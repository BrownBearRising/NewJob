// Anschreiben: Vorlage mit Platzhaltern + Prüfungen.
export interface LetterTemplate {
  subject: string;
  body: string;
}
export interface Letter {
  jobId?: string;
  company: string;
  role: string;
  contact: string; // z. B. „Frau Müller“ – leer = „Sehr geehrte Damen und Herren“
  address: string; // mehrzeilig
  place: string;
  date: string; // ISO yyyy-mm-dd
  subject: string;
  body: string;
  fields: Record<string, string>; // Einstieg, Firmenbezug, …
}

export const PLACEHOLDER_HELP: Record<string, string> = {
  Einstieg: 'Persönlicher Einstieg: Bezug zur Anzeige/Empfehlung/Gespräch (1–2 Sätze, kein „Hiermit bewerbe ich mich…“).',
  'AktuelleTätigkeit': 'Aktuelle Rolle und Schwerpunkt – was du heute verantwortest.',
  Belege: 'Zwei, drei konkrete Belege passend zur Anzeige (Werkzeuge, Ergebnisse, Zahlen).',
  Firmenbezug: 'Warum genau diese Firma? Konkret (Produkt, Projekt, Technologie) – 1–2 Sätze.',
};

/** Generische Vorlage (öffentlicher Code – keine persönlichen Inhalte). Die eigene Vorlage wird verschlüsselt in der App gespeichert. */
export const DEFAULT_TEMPLATE: LetterTemplate = {
  subject: 'Bewerbung als {{Stelle}}',
  body: `{{Einstieg}}

{{AktuelleTätigkeit}}

{{Belege}}

{{Firmenbezug}}

Ich freue mich über die Möglichkeit, mich persönlich vorzustellen und gemeinsam zu besprechen, wie ich {{Firma}} mit meiner Erfahrung unterstützen kann.`,
};

const fmtDate = (iso: string) => {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });
};
export const datePlace = (l: Letter) => `${l.place}, ${fmtDate(l.date)}`;

export function salutation(contact: string): string {
  const c = contact.trim();
  if (/^frau\s/i.test(c)) return `Sehr geehrte ${c},`;
  if (/^herr\s/i.test(c)) return `Sehr geehrter ${c},`;
  return c ? `Guten Tag ${c},` : 'Sehr geehrte Damen und Herren,';
}

/** Ersetzt {{Platzhalter}}; unbekannte bleiben stehen (werden in der Prüfung gemeldet). */
export function fill(text: string, l: Letter): string {
  const vals: Record<string, string> = { Firma: l.company, Stelle: l.role, ...l.fields };
  return text.replace(/\{\{\s*([\wÄÖÜäöüß]+)\s*\}\}/g, (m, k: string) => (vals[k]?.trim() ? vals[k].trim() : m));
}

export interface LetterFinding {
  severity: 'ok' | 'warn' | 'info';
  text: string;
}

export function checkLetter(l: Letter, otherCompanies: string[] = []): LetterFinding[] {
  const body = fill(l.body, l);
  const subject = fill(l.subject, l);
  const all = `${subject}\n${body}`;
  const f: LetterFinding[] = [];
  const open = [...new Set([...all.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map((m) => m[1]))];
  if (open.length) f.push({ severity: 'warn', text: `Offene Platzhalter: ${open.join(', ')}` });
  if (!l.company.trim()) f.push({ severity: 'warn', text: 'Firma fehlt.' });
  const wrong = otherCompanies.filter((c) => c.trim().length > 2 && c.trim().toLowerCase() !== l.company.trim().toLowerCase() && all.toLowerCase().includes(c.trim().toLowerCase()));
  if (wrong.length) f.push({ severity: 'warn', text: `Anderer Firmenname im Text: ${wrong.join(', ')} – Kopierfehler?` });
  if (!l.contact.trim()) f.push({ severity: 'info', text: '„Sehr geehrte Damen und Herren“ – wenn möglich Ansprechperson recherchieren (Anzeige, LinkedIn, Anruf).' });
  if (/^\s*hiermit bewerbe ich mich/i.test(body)) f.push({ severity: 'warn', text: 'Einstieg „Hiermit bewerbe ich mich…“ ist eine Standardfloskel – persönlich einsteigen.' });
  const words = body.split(/\s+/).filter(Boolean).length;
  f.push(words > 400 ? { severity: 'warn', text: `${words} Wörter – vermutlich länger als eine Seite (Ziel ≤ 350–400).` } : { severity: 'ok', text: `${words} Wörter – passt auf eine Seite.` });
  if (!l.address.trim()) f.push({ severity: 'info', text: 'Empfängeradresse fehlt (bei E-Mail/Portal optional).' });
  if (l.company && !body.toLowerCase().includes(l.company.toLowerCase())) f.push({ severity: 'info', text: 'Firmenname kommt im Text nicht vor – Bezug zur Firma ist stärker, wenn er konkret ist.' });
  return f;
}

export const letterFileBase = (name: string, company: string) =>
  `Anschreiben_${name.trim().replace(/\s+/g, '_')}_${company.trim().replace(/\s+/g, '_')}`.replace(/[^\wÄÖÜäöüß_-]/g, '');
