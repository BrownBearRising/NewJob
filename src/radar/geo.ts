// Kleines Ortsverzeichnis Raum München (Näherungswerte) für Radius-Prüfung ohne externe Dienste.
const PLACES: Record<string, [number, number]> = {
  münchen: [48.137, 11.575], munich: [48.137, 11.575], garching: [48.249, 11.651], unterschleißheim: [48.28, 11.57], ismaning: [48.226, 11.686],
  unterföhring: [48.19, 11.65], ottobrunn: [48.06, 11.66], taufkirchen: [48.05, 11.61], neubiberg: [48.08, 11.66], haar: [48.11, 11.73],
  planegg: [48.1, 11.43], martinsried: [48.1, 11.46], freising: [48.4, 11.74], erding: [48.3, 11.9], dachau: [48.26, 11.43],
  fürstenfeldbruck: [48.18, 11.25], starnberg: [48.0, 11.34], germering: [48.13, 11.37], oberschleißheim: [48.25, 11.56], aschheim: [48.17, 11.72],
  grasbrunn: [48.08, 11.74], kirchheim: [48.17, 11.77], poing: [48.17, 11.81], 'markt schwaben': [48.19, 11.87], ebersberg: [48.08, 11.97],
  wolfratshausen: [47.91, 11.43], holzkirchen: [47.88, 11.7], gilching: [48.11, 11.31], weßling: [48.08, 11.21], oberpfaffenhofen: [48.08, 11.28],
  eching: [48.3, 11.62], neufahrn: [48.32, 11.67], hallbergmoos: [48.34, 11.74], puchheim: [48.17, 11.35], karlsfeld: [48.22, 11.46],
  augsburg: [48.37, 10.9], ingolstadt: [48.76, 11.42], rosenheim: [47.86, 12.12], landshut: [48.54, 12.15], nürnberg: [49.45, 11.08],
  stuttgart: [48.78, 9.18], berlin: [52.52, 13.4], hamburg: [53.55, 10.0], köln: [50.94, 6.96], frankfurt: [50.11, 8.68], düsseldorf: [51.23, 6.78],
};
const rad = (d: number) => (d * Math.PI) / 180;
export function haversineKm(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
const key = (s: string) => s.toLowerCase();
/** Entfernung in km zwischen Ortstext und Heimatort, undefined wenn unbekannt. Längster Treffer zuerst („markt schwaben“). */
export function distanceKm(locationText: string, homeCity: string): number | undefined {
  const home = PLACES[key(homeCity)];
  if (!home) return undefined;
  const t = key(locationText);
  const names = Object.keys(PLACES).sort((a, b) => b.length - a.length);
  const hit = names.find((n) => new RegExp(`(^|[^a-zäöüß])${n.replace(/[+*?^$()[\]{}|\\]/g, '\\$&')}($|[^a-zäöüß])`).test(t));
  return hit ? Math.round(haversineKm(home, PLACES[hit])) : undefined;
}

const FOREIGN = ['amsterdam', 'rotterdam', 'zürich', 'zurich', 'genf', 'basel', 'bern', 'wien', 'vienna', 'salzburg', 'graz', 'paris', 'london', 'dublin', 'madrid', 'barcelona', 'lisbon', 'lissabon', 'porto', 'warsaw', 'warschau', 'krakow', 'prague', 'prag', 'budapest', 'bucharest', 'milan', 'mailand', 'rome', 'rom', 'brussels', 'brüssel', 'copenhagen', 'kopenhagen', 'stockholm', 'oslo', 'helsinki', 'tallinn', 'riga', 'vilnius', 'athens', 'istanbul', 'dubai', 'singapore', 'new york', 'san francisco', 'toronto', 'netherlands', 'niederlande', 'switzerland', 'schweiz', 'austria', 'österreich', 'france', 'frankreich', 'spain', 'spanien', 'portugal', 'poland', 'polen', 'ireland', 'irland', 'united kingdom', 'uk', 'usa', 'italy', 'italien', 'belgium', 'belgien',
  // weltweite Firmen-Feeds (z. B. Greenhouse/Ashby): Remote-Stellen außerhalb Europas
  'us', 'united states', 'canada', 'kanada', 'ontario', 'quebec', 'vancouver', 'montreal', 'washington', 'dc', 'seattle', 'boston', 'chicago', 'austin', 'los angeles', 'california', 'texas', 'nyc', 'north america', 'americas', 'amer', 'latam', 'apac', 'mexico', 'brazil', 'são paulo', 'sao paulo', 'tokyo', 'japan', 'seoul', 'korea', 'india', 'bangalore', 'bengaluru', 'sydney', 'australia', 'israel', 'tel aviv', 'china', 'beijing', 'shanghai', 'hong kong', 'taiwan', 'taipei'];
/** Region in Klammern im Titel, z. B. „Technical Project Manager (AMER)“ – nur Regionen, keine Städte (sonst träfe „DC“ auch „DC/DC“). */
export const foreignRegionInTitle = (title: string): boolean => /\((?:amer|americas|apac|latam|north america|us|usa|canada)\)/i.test(title);

/** Ortsangabe nennt eindeutig ein Ausland (reine Heuristik). */
export const isForeign = (loc: string): boolean =>
  FOREIGN.some((f) => new RegExp(`(^|[^a-zäöüß])${f}($|[^a-zäöüß])`).test(loc.toLowerCase()));
