// Einteilung der Arbeitgeber: OEM / Großunternehmen / Zulieferer / Dienstleister / Vermittlung / Zeitarbeit / sonstige.
// Reihenfolge: eigene Zuordnung > Bundesagentur-Merkmal (Zeitarbeit/private Vermittlung) > Listen > Anzeigentext > sonstige.
import { norm } from './text';

export const CATEGORIES = ['oem', 'konzern', 'zulieferer', 'sonstige', 'dienstleister', 'vermittler', 'zeitarbeit'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = {
  oem: 'OEM / Hersteller',
  konzern: 'Großunternehmen',
  zulieferer: 'Zulieferer',
  sonstige: 'Mittelstand / unbekannt',
  dienstleister: 'Engineering-/IT-Dienstleister',
  vermittler: 'Personalvermittlung',
  zeitarbeit: 'Zeitarbeit',
};

const LISTS: Record<Exclude<Category, 'sonstige'>, string[]> = {
  oem: ['bmw', 'audi', 'volkswagen', 'vw', 'mercedes-benz', 'mercedes benz', 'porsche', 'man truck', 'daimler truck', 'ford', 'opel', 'stellantis', 'tesla', 'toyota', 'hyundai', 'renault', 'volvo', 'jaguar land rover', 'cariad', 'mbition', 'airbus', 'siemens mobility', 'alstom', 'stadler', 'eurocopter'],
  zulieferer: ['bosch', 'continental', 'zf', 'zf friedrichshafen', 'schaeffler', 'valeo', 'magna', 'aptiv', 'denso', 'forvia', 'hella', 'faurecia', 'mahle', 'webasto', 'brose', 'dräxlmaier', 'draexlmaier', 'harman', 'elektrobit', 'vector informatik', 'preh', 'marquardt', 'leoni', 'kostal', 'knorr-bremse', 'knorr bremse', 'mann+hummel', 'benteler', 'eberspächer', 'hirschvogel', 'mtu aero engines'],
  konzern: ['siemens', 'siemens healthineers', 'siemens energy', 'infineon', 'rohde & schwarz', 'rohde schwarz', 'hensoldt', 'allianz', 'munich re', 'münchener rück', 'deutsche telekom', 'telekom', 't-systems', 'vodafone', 'telefónica', 'telefonica', 'microsoft', 'apple', 'google', 'amazon', 'intel', 'qualcomm', 'texas instruments', 'nxp', 'ibm', 'sap', 'oracle', 'bsh', 'linde', 'wacker', 'tüv süd', 'giesecke+devrient', 'giesecke devrient', 'deutsche bahn', 'db systel', 'lufthansa', 'knds', 'krauss-maffei', 'mbda', 'diehl', 'rheinmetall', 'bwi', 'osram', 'nokia', 'ericsson', 'huawei', 'fujitsu', 'celonis', 'sixt', 'prosiebensat'],
  dienstleister: ['bertrandt', 'alten', 'akkodis', 'edag', 'iav', 'fev', 'ferchau', 'segula', 'expleo', 'mbtech', 'capgemini', 'accenture', 'msg', 'adesso', 'sopra steria', 'cgi', 'tata consultancy', 'infosys', 'wipro', 'cognizant', 'p3 group', 'mhp', 'umlaut', 'assystem', 'brunel', 'mgm technology', 'mgm consulting', 'da vinci engineering'],
  vermittler: ['hays', 'michael page', 'robert half', 'joyit', 'constaff', 'blu professionals', 'experis', 'modis', 'gulp', 'etengo', 'solcom', 'westhouse', 'computer futures', 'progressive recruitment', 'amadeus fire', 'darwin recruitment', 'nigel frank', 'karrierecoach'],
  zeitarbeit: ['randstad', 'adecco', 'manpower', 'persona service', 'orizon', 'tempton', 'gi group', 'dis ag', 'puro', 'timepartner', 'piening', 'i.k. hofmann', 'autovision'],
};
const ORDER: Exclude<Category, 'sonstige'>[] = ['zeitarbeit', 'vermittler', 'dienstleister', 'oem', 'zulieferer', 'konzern'];

const hasName = (company: string, name: string) => ` ${norm(company)} `.includes(` ${norm(name)} `);

/** Mitarbeiterzahl aus Text wie „über 300.000 Mitarbeitende“ / „120,000 employees“. */
export function employeeCount(text: string): number | undefined {
  const m = text.match(/(\d{1,3}(?:[.,\s]\d{3})+|\d{3,6})\s*(?:\+\s*)?(?:mitarbeitende|mitarbeiter(?:innen)?|beschäftigte|kolleg(?:inn)?en|employees|people)/i);
  if (!m) return undefined;
  const n = Number(m[1].replace(/[.,\s]/g, ''));
  return n >= 10 && n < 5_000_000 ? n : undefined;
}

export interface Classification {
  cat: Category;
  why: string;
}

export function classify(
  company: string,
  text: string,
  opts: { overrides?: Record<string, Category>; baZeitarbeit?: boolean; baPav?: boolean } = {},
): Classification {
  for (const [name, cat] of Object.entries(opts.overrides ?? {})) if (name.trim() && hasName(company, name)) return { cat, why: 'eigene Zuordnung' };
  if (opts.baZeitarbeit) return { cat: 'zeitarbeit', why: 'Bundesagentur: Zeitarbeit' };
  if (opts.baPav) return { cat: 'vermittler', why: 'Bundesagentur: private Vermittlung' };
  for (const cat of ORDER) if (LISTS[cat].some((n) => hasName(company, n))) return { cat, why: 'Firmenliste' };
  if (/recruit|personalberatung|personalvermittlung|headhunt|executive search/i.test(company)) return { cat: 'vermittler', why: 'Firmenname' };
  const head = text.slice(0, 2500);
  if (/arbeitnehmerüberlassung|zeitarbeit/i.test(head)) return { cat: 'zeitarbeit', why: 'Anzeigentext' };
  if (/(?:für|im auftrag) (?:unsere[nmrs]?|einen?|einem) (?:[a-zäöüß-]+ ){0,2}(?:kunden|mandanten)|unser (?:kunde|mandant)/i.test(head)) return { cat: 'vermittler', why: 'Anzeigentext („für unseren Kunden“)' };
  const n = employeeCount(text);
  if (n !== undefined && n >= 2000) return { cat: 'konzern', why: `Anzeigentext: ca. ${n.toLocaleString('de-DE')} Beschäftigte` };
  return { cat: 'sonstige', why: n !== undefined ? `Anzeigentext: ca. ${n.toLocaleString('de-DE')} Beschäftigte` : 'keine Zuordnung' };
}

export interface CompanyPrefs {
  overrides: Record<string, Category>;
  bonus: Partial<Record<Category, number>>;
  exclude: Category[];
}
export const DEFAULT_PREFS: CompanyPrefs = {
  overrides: {},
  bonus: { oem: 15, konzern: 12, zulieferer: 8, sonstige: 0, dienstleister: -8, vermittler: -12, zeitarbeit: -20 },
  exclude: ['zeitarbeit'],
};
