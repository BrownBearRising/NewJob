// „Claude fragen“ im Master-Editor: Teile als Text an Claude, Vorschläge zurück in den Master (IDs nach Position, damit Varianten und Fragen dranbleiben).
import { uid, type Bullet, type SkillGroup } from './model';

const lines = (text: string) => text.split('\n').map((l) => l.replace(/^\s*[-•*]\s+/, '').trim()).filter(Boolean);

export const bulletsText = (b: Bullet[]) => b.map((x) => x.text).join('\n');
export const linesToBullets = (text: string, old: Bullet[]): Bullet[] => lines(text).map((t, i) => ({ id: old[i]?.id ?? uid(), text: t }));

export const skillsText = (s: SkillGroup[]) => s.map((x) => `${x.group}: ${x.items}`).join('\n');
export const linesToSkills = (text: string, old: SkillGroup[]): SkillGroup[] =>
  lines(text).map((l, i) => {
    const k = l.indexOf(':');
    return { id: old[i]?.id ?? uid(), group: k < 0 ? '' : l.slice(0, k).trim(), items: (k < 0 ? l : l.slice(k + 1)).trim() };
  });
