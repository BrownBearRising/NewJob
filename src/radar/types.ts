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
  ref?: string; // Quell-Referenz (Arbeitsagentur: Referenznummer)
  fullText?: boolean; // Beschreibung ist Volltext
  salaryMin?: number;
  salaryMax?: number;
  distanceKm?: number;
  score?: number;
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
  sources: SourceStatus[];
  jobs: Job[];
}
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
