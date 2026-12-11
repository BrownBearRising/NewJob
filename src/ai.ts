// KI-Aufrufe direkt aus dem Browser mit eigenem Anthropic-Key. Key liegt verschlüsselt im Tresor (pro Gerät, nicht im Sync).
import { numbersNotIn } from './cv/questions';
import { loadSecret, saveSecret } from './store';

export interface AiConfig { key: string; model: string }
export const AI_MODELS = [
  ['claude-opus-5-5', 'Opus 5.5 (beste Formulierungen)'],
  ['claude-sonnet-5-5', 'Sonnet 5.5 (etwa halb so teuer)'],
] as const;
export const loadAiConfig = () => loadSecret<AiConfig>('anthropic');
export const saveAiConfig = (c: AiConfig) => saveSecret('anthropic', c);

async function client(key: string) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk'); // erst bei Bedarf laden
  return new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
}

/** Kurzer Testaufruf (Bruchteil eines Cents); gibt die Antwort von Claude zurück. */
export async function testAi(c: AiConfig): Promise<string> {
  const r = await (await client(c.key)).beta.messages.create({
    model: c.model,
    max_tokens: 1024,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default', // bei einer Ablehnung übernimmt automatisch ein passendes Modell
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content: 'Antworte nur mit dem Wort: Verbunden' }],
  });
  return r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('') || `keine Textantwort (stop_reason: ${r.stop_reason})`;
}

const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: { type: 'object', properties: { bulletId: { type: 'string' }, question: { type: 'string' }, hint: { type: 'string' } }, required: ['bulletId', 'question', 'hint'], additionalProperties: false },
    },
  },
  required: ['questions'],
  additionalProperties: false,
} as const;

const SUGGESTION_SCHEMA = {
  type: 'object',
  properties: { text: { type: 'string' }, note: { type: 'string' } },
  required: ['text', 'note'],
  additionalProperties: false,
} as const;

type Questions = { questions: { bulletId: string; question: string; hint: string }[] };
type Suggestion = { text: string; note: string };

/** Ein Aufruf mit festem JSON-Format; wirft, wenn keine auswertbare Antwort kommt. */
async function ask<T>(c: AiConfig, system: string, user: string, schema: { type: 'object' }, effort: 'low' | 'medium'): Promise<T> {
  const { betaJSONSchemaOutputFormat } = await import('@anthropic-ai/sdk/helpers/beta/json-schema.mjs');
  const r = await (await client(c.key)).beta.messages.parse({
    model: c.model,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort, format: betaJSONSchemaOutputFormat(schema) },
    system,
    messages: [{ role: 'user', content: user }],
  });
  if (!r.parsed_output) throw new Error(`keine auswertbare Antwort (stop_reason: ${r.stop_reason})`);
  return r.parsed_output as T;
}

const QUESTIONS_SYSTEM = `Du hilfst einer Person, ihren Lebenslauf messbar zu machen. Du bekommst Stichpunkte einer Station oder eines Projekts, die noch keine Zahl enthalten.
Stelle zu jedem Stichpunkt genau eine konkrete Frage nach einer Zahl, die die Person aus ihrer Arbeit kennt oder abschätzen kann: Menge, Häufigkeit, Dauer, Teamgröße, Umfang oder ein messbares Ergebnis (z. B. Zeitersparnis, abgebaute Fehler).
Gib in "hint" kurz an, wo sie die Zahl finden kann (z. B. Tracking- oder ALM-Werkzeug, Releaseplan, Kalender, Protokolle, Jahresgespräch).
Schlage selbst keine Zahlen vor und unterstelle keine Ergebnisse. Deutsch, Du-Form. "bulletId" ist die ID in eckigen Klammern vor dem Stichpunkt.`;

/** Schritt ②: konkrete Zahlenfragen zu Stichpunkten ohne Zahl. */
export async function generateQuestions(c: AiConfig, context: string, bullets: { id: string; text: string }[]) {
  const user = `<station>${context}</station>\n<stichpunkte>\n${bullets.map((b) => `[${b.id}] ${b.text}`).join('\n')}\n</stichpunkte>`;
  const out = await ask<Questions>(c, QUESTIONS_SYSTEM, user, QUESTIONS_SCHEMA, 'low');
  const ids = new Set(bullets.map((b) => b.id));
  return out.questions.filter((q) => ids.has(q.bulletId));
}

const RULES = `Regeln:
1. Verwende nur Fakten aus dem alten Text, den Antworten und den Fakten. Erfinde nichts dazu: keine Zahlen, keine Ergebnisse, keine Werkzeuge.
2. Schreibe Zahlen als Ziffern. „ca.“ aus einer Antwort bleibt erhalten.
3. Deutsch, sachlich, ohne Floskeln. Schlagwörter aus der Liste nur verwenden, wenn der Inhalt sie wirklich belegt.
4. Gib in "note" in einem Satz an, was du geändert hast.`;

const BULLET_SYSTEM = `Du formulierst einen Stichpunkt eines Lebenslaufs neu, nach dem Muster Verb + was + wie/womit + messbares Ergebnis, höchstens etwa 35 Wörter.
Setze die Antworten der Person an die passende Stelle und ersetze dabei den zugehörigen Platzhalter in eckigen Klammern.
Antwort „unbekannt“: Platzhalter entfernen und den Satz ohne diese Angabe formulieren. Antwort „nein“: die betroffene Aussage entfernen. Antwort „ja“: Aussage behalten, Platzhalter entfernen.
Platzhalter ohne Antwort bleiben unverändert stehen.
${RULES}`;

const SUMMARY_SYSTEM = `Du überarbeitest ein Kurzprofil eines Lebenslaufs (2–3 Sätze). Setze die genannten Formulierungsthemen um, soweit die Fakten sie belegen; alles andere bleibt inhaltlich gleich.
${RULES}`;

const keywordLine = (keywords: string[]) => (keywords.length ? `\n<schlagwoerter>${keywords.join(', ')}</schlagwoerter>` : '');

async function suggest(c: AiConfig, system: string, user: string, source: string) {
  const out = await ask<Suggestion>(c, system, user, SUGGESTION_SCHEMA, 'medium');
  const invented = numbersNotIn(source, out.text);
  if (invented.length) throw new Error(`Vorschlag verworfen: enthält Zahlen, die nicht von dir stammen (${invented.join(', ')}). Bitte neu erzeugen.`);
  return out;
}

export interface Answer { question: string; placeholder?: string; answer: string }

/** Schritt ③: Stichpunkt mit den Antworten neu formulieren (Zahlen-Wächter inklusive). */
export function suggestBullet(c: AiConfig, i: { context: string; text: string; answers: Answer[]; keywords: string[] }) {
  const answers = i.answers.map((a) => `- ${a.question}${a.placeholder ? ` (Platzhalter ${a.placeholder})` : ''}: ${a.answer}`).join('\n');
  const user = `<station>${i.context}</station>\n<alter_text>${i.text}</alter_text>\n<antworten>\n${answers}\n</antworten>${keywordLine(i.keywords)}`;
  return suggest(c, BULLET_SYSTEM, user, `${i.text}\n${i.answers.map((a) => a.answer).join('\n')}`);
}

/** Schritt ③: Kurzprofil zu den Formulierungsthemen der Analyse überarbeiten. */
export function suggestSummary(c: AiConfig, i: { text: string; themes: { name: string; wording?: string }[]; facts: string[]; keywords: string[] }) {
  const themes = i.themes.map((t) => `- ${t.name}${t.wording ? `: ${t.wording}` : ''}`).join('\n');
  const user = `<alter_text>${i.text}</alter_text>\n<themen>\n${themes}\n</themen>\n<fakten>\n${i.facts.join('\n')}\n</fakten>${keywordLine(i.keywords)}`;
  return suggest(c, SUMMARY_SYSTEM, user, `${i.text}\n${i.facts.join('\n')}`);
}
