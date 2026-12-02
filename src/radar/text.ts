const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß' };
export const decodeEntities = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] ?? m;
  });

/** HTML (auch doppelt escaped) → Klartext. */
export function htmlToText(html: string): string {
  let s = decodeEntities(html);
  if (/&lt;|&gt;/i.test(html)) s = decodeEntities(s); // doppelt escaped (z. B. Arbeitnow)
  return s
    .replace(/<(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Für Vergleiche: klein, ohne (m/w/d), Satzzeichen → Leerzeichen. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/\((m|w|d|f|x|\/|\s|\*|:)+\)/g, ' ')
    .replace(/[^a-z0-9äöüß&+#]+/g, ' ')
    .trim();
}
export const squash = (s: string) => norm(s).replace(/ /g, '');
