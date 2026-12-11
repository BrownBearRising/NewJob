// KI-Aufrufe direkt aus dem Browser mit eigenem Anthropic-Key. Key liegt verschlüsselt im Tresor (pro Gerät, nicht im Sync).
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
