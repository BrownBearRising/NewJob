// „Claude fragen“ an einem Teil des Master-Editors: eigene Frage/Anweisung oder Empfehlung, Vorschlag zum Übernehmen.
import { useState } from 'preact/hooks';
import { reviewBlock, type AiConfig, type Review } from '../ai';

const area = (e: Event) => (e.target as HTMLTextAreaElement).value;

export function AskClaude({ ai, kind, label, text, keywords, onAccept }: { ai?: AiConfig; kind: string; label: string; text: string; keywords: string[]; onAccept: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [r, setR] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!open) return <button class="ghost" onClick={() => setOpen(true)}>✦ Claude fragen</button>;

  const go = async (instruction: string) => {
    setBusy(true);
    setErr('');
    try {
      setR(await reviewBlock(ai!, { kind, label, text, instruction, keywords }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const close = () => (setOpen(false), setQ(''), setR(null), setErr(''));
  return (
    <div class="arow">
      {!ai?.key && <p class="muted">Zuerst KI-Key unter Einstellungen → KI (Anthropic) eintragen.</p>}
      <label>Frage oder Anweisung an Claude<textarea rows={2} value={q} placeholder="z. B. „Passt das für Testmanager-Stellen?“ oder „kürzer, Teststrategie nach vorn“" onInput={(e) => setQ(area(e))} /></label>
      <div class="row">
        <button disabled={busy || !ai?.key || !q.trim()} onClick={() => go(q)}>{busy ? 'Claude überlegt …' : 'Senden'}</button>
        <button class="ghost" disabled={busy || !ai?.key} onClick={() => go('')}>Empfehlung</button>
        <button class="ghost" onClick={close}>Schließen</button>
      </div>
      {err && <p class="error">{err}</p>}
      {r && (
        <div>
          {r.answer && <p>{r.answer}</p>}
          {r.text ? (
            <>
              {r.warning && <div class="error">⚠ {r.warning}</div>}
              <label>Vorschlag (bearbeitbar)<textarea rows={Math.min(12, r.text.split('\n').length + 2)} value={r.text} onInput={(e) => setR({ ...r, text: area(e) })} /></label>
              <div class="row">
                <button onClick={() => (onAccept(r.text), setR(null))}>Übernehmen</button>
                <button class="ghost" onClick={() => setR(null)}>Verwerfen</button>
              </div>
            </>
          ) : (
            <p class="muted">Kein Änderungsvorschlag.</p>
          )}
        </div>
      )}
    </div>
  );
}
