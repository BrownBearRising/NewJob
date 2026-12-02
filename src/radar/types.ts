export interface AiResult {
  fit: number; // 0–100
  summary: string;
  matches: string[];
  missing: string[];
  flags: string[];
  recommendation: 'bewerben' | 'prüfen' | 'überspringen';
  model: string;
}
export interface Job {
  id: string;
  source: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  url: string;
  description: string; // Klartext
  publishedAt: string; // ISO
  firstSeen: string; // ISO
  salaryText?: string;
  ref?: string;
  firstPublished?: string; // Erstveröffentlichung laut Quelle (ISO)
  flags?: string[]; // z. B. Dauerausschreibung
  companyType?: string; // Kategorie (companyType.ts)
  companyTypeWhy?: string;
  baZeitarbeit?: boolean; // laut Bundesagentur
  baPav?: boolean; // private Arbeitsvermittlung laut Bundesagentur // Quell-Referenz (Arbeitsagentur: Referenznummer)
  fullText?: boolean; // Beschreibung ist Volltext
  salaryMin?: number;
  salaryMax?: number;
  distanceKm?: number;
  score?: number;
  ai?: AiResult;
  combined?: number; // Regel-Score und KI-Passung gemischt
  reasons?: string[];
  isNew?: boolean;
}
export interface SourceStatus {
  name: string;
  ok: boolean;
  count: number;
  error?: string;
}
export interface Inbox {
  generatedAt: string;
  drops?: Record<string, Record<string, number>>; // Warum Anzeigen ausgefiltert wurden, je Quelle
  dropSamples?: Record<string, Record<string, string[]>>; // Beispiele dazu
  sources: SourceStatus[];
  jobs: Job[];
}
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
