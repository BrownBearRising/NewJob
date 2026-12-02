import type { RadarConfig } from './config';
import type { Fetcher, Job } from './types';

/** Push über ntfy: nur Titel, Firma, Score und Link – keine persönlichen Daten. */
export async function pushTopHits(fetcher: Fetcher, cfg: RadarConfig, jobs: Job[]): Promise<{ sent: number; error?: string }> {
  const n = cfg.notify.ntfy;
  if (!n.enabled || !n.topic.trim()) return { sent: 0 };
  const server = (n.server || 'https://ntfy.sh').replace(/\/+$/, '');
  const hits = jobs.filter((j) => j.isNew && (j.combined ?? j.score ?? 0) >= cfg.scoring.thresholds.push);
  const max = n.maxPerRun ?? 5;
  let sent = 0;
  try {
    for (const j of hits.slice(0, max)) {
      const r = await fetcher(`${server}/${encodeURIComponent(n.topic.trim())}`, {
        method: 'POST',
        headers: { Title: asciiHeader(`${j.combined ?? j.score} | ${j.title}`), Click: j.url, Tags: 'briefcase', Priority: (j.combined ?? j.score ?? 0) >= 85 ? '4' : '3' },
        body: `${j.company} · ${j.location || 'Ort ?'}${j.flags?.length ? ` · ⚠ ${j.flags.join(', ')}` : ''}`,
      });
      if (!r.ok) throw new Error(`ntfy HTTP ${r.status}`);
      sent++;
    }
    if (hits.length > max) {
      await fetcher(`${server}/${encodeURIComponent(n.topic.trim())}`, { method: 'POST', headers: { Title: 'Weitere Top-Treffer' }, body: `${hits.length - max} weitere Top-Treffer in der Inbox.` });
    }
    return { sent };
  } catch (e) {
    return { sent, error: (e as Error).message };
  }
}

/** HTTP-Header dürfen nur ISO-8859-1 enthalten → Umlaute ersetzen, Rest entfernen. */
export const asciiHeader = (s: string) =>
  s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[^\x20-\x7e]/g, '').slice(0, 200);
