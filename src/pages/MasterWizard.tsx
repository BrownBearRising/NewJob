// Geführter Ablauf über dem Master-Editor: ① Stand · ② Fragen · ③ Formulieren · ⑤ Abschluss (④ Neues folgt in Stufe 3).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { generateQuestions, loadAiConfig, suggestBullet, suggestSummary, type AiConfig } from '../ai';
import { THEMES } from '../analysis/themes';
import type { MasterCv } from '../cv/model';
import { experienceSince, mergeQuestions, type CvQuestion } from '../cv/questions';
import { groupsOf, hasNumber, jobKeywords, masterStatus, PLACEHOLDER, wordingThemes, type Override } from '../cv/status';
import { loadInbox } from '../radar/client';
import type { Job } from '../radar/types';
import { list, save } from '../store';
import { loadConfig } from '../sync';

const STEPS = ['① Stand', '② Fragen', '③ Formulieren', '④ Neues', '⑤ Prüfen & übernehmen'];
const READY = [0, 1, 2, 4];
const QID = 'cv-questions';
const NO_KEY = 'Zuerst KI-Key unter Einstellungen → KI (Anthropic) eintragen.';
type Upd = (fn: (m: MasterCv) => void) => void;
type Suggestion = { text: string; note: string };

export function MasterWizard({ m, update }: { m: MasterCv; update: Upd }) {
  const [step, setStep] = useState(0);
  const [jobs, setJobs] = useState<Job[] | null | undefined>(undefined); // undefined = lädt, null = nicht verfügbar
  const [ov, setOv] = useState<Record<string, Override>>({});
  const [stored, setStored] = useState<CvQuestion[] | null>(null);
  const [ai, setAi] = useState<AiConfig | undefined>();

  useEffect(() => {
    (async () => {
      setStored((await list<{ items: CvQuestion[] }>(QID))[0]?.items ?? []);
      setAi(await loadAiConfig());
      const notes = await list<{ overrides: Record<string, Override> }>('analysis-note');
      if (notes[0]) setOv(notes[0].overrides ?? {});
      const c = await loadConfig();
      const inbox = c ? await loadInbox(c).catch(() => null) : null;
      setJobs(inbox?.jobs ?? null);
    })();
  }, []);

  const wording = jobs === undefined ? ['Analyse lädt …'] : jobs && wordingThemes(m, jobs, ov);
  const checks = useMemo(() => masterStatus(m, wording), [m, jobs, ov]);
  const open = checks.filter((c) => !c.ok);
  const keywords = useMemo(() => (jobs ? jobKeywords(jobs) : []), [jobs]);
  const questions = useMemo(() => (stored ? mergeQuestions(stored, m) : []), [stored, m]);
  const saveQuestions = (items: CvQuestion[]) => {
    setStored(items);
    void save(QID, { items }, QID);
  };
  const setQ = (key: string, patch: Partial<CvQuestion>) => saveQuestions(questions.map((q) => (q.key === key ? { ...q, ...patch } : q)));

  const groups = groupsOf(m);
  const bulletText = new Map(groups.flatMap((g) => g.bullets.map((b) => [b.id, b.text] as const)));
  const contextOf = (id: string) => {
    const e = m.experience.find((x) => x.id === id);
    const p = m.projects.find((x) => x.id === id);
    return e ? `${e.title} | ${e.company}` : p ? `${p.title} | ${p.role}` : '';
  };

  // ② Fragen
  const visible = questions.filter((q) => q.state !== 'applied');
  const [gen, setGen] = useState<Record<string, string>>({});
  const addAiQuestions = async (gid: string) => {
    const g = groups.find((x) => x.id === gid)!;
    const bullets = g.bullets.filter((b) => !hasNumber(b.text) && !b.text.match(PLACEHOLDER) && !questions.some((q) => q.bulletId === b.id && q.state !== 'applied'));
    if (!bullets.length) return setGen({ ...gen, [gid]: 'Alle Stichpunkte ohne Zahl haben schon eine Frage.' });
    setGen({ ...gen, [gid]: 'Claude überlegt Fragen …' });
    try {
      const qs = await generateQuestions(ai!, contextOf(gid), bullets.map((b) => ({ id: b.id, text: b.text })));
      saveQuestions([...questions, ...qs.map((q, i) => ({ key: `${q.bulletId}:ki:${Date.now()}:${i}`, ownerId: gid, bulletId: q.bulletId, question: q.question, hint: q.hint, state: 'open' as const }))]);
      setGen({ ...gen, [gid]: '' });
    } catch (e) {
      setGen({ ...gen, [gid]: 'Fehler: ' + (e as Error).message });
    }
  };

  // ③ Formulieren: Stichpunkte mit beantworteten Fragen
  const ready = [...new Set(questions.filter((q) => q.state === 'answered' || q.state === 'unknown').map((q) => q.bulletId))];
  const answersFor = (bid: string) => questions.filter((q) => q.bulletId === bid && (q.state === 'answered' || q.state === 'unknown'));
  const acceptBullet = (bid: string, text: string) => {
    update((x) => {
      for (const g of [...x.experience, ...x.projects]) for (const b of g.bullets) if (b.id === bid) b.text = text;
    });
    const done = new Set(answersFor(bid).map((q) => q.key));
    saveQuestions(questions.map((q) => (done.has(q.key) ? { ...q, state: 'applied' } : q)));
  };
  const themes = (wording ?? []).flatMap((n) => THEMES.filter((t) => t.name === n)).map((t) => ({ name: t.name, wording: t.wording }));
  const facts = [experienceSince(m)].filter((f): f is string => !!f);

  return (
    <div class="card">
      <h2>Master fertigstellen</h2>
      <div class="row">
        {STEPS.map((s, i) => (
          <button class={step === i ? '' : 'ghost'} disabled={!READY.includes(i)} title={READY.includes(i) ? '' : 'kommt in Stufe 3'} onClick={() => setStep(i)}>{s}</button>
        ))}
      </div>
      <p class="muted">④ Neues folgt als Nächstes. Bis dahin: Neues unten im Editor direkt eintragen.</p>

      {step === 0 && (open.length ? open.map((c) => (
        <div class="arow">
          <b>{c.todo}</b>
          <ul>{c.open.map((o) => <li>{o}</li>)}</ul>
          {c.id === 'wording' && <a href="#/analyse">Details in der Analyse →</a>}
        </div>
      )) : <p>Nichts offen.</p>)}

      {step === 1 && (
        <>
          <p class="muted">{visible.filter((q) => q.state === 'open' || q.state === 'later').length} offen · {ready.length} Stichpunkte bereit für ③ Formulieren. Schätzungen mit „ca.“ sind in Ordnung.</p>
          {groups.filter((g) => g.needsNumbers || visible.some((q) => q.ownerId === g.id)).map((g) => (
            <div class="arow">
              <b>{g.label}</b>
              {visible.filter((q) => q.ownerId === g.id).map((q) => <QuestionRow key={q.key} q={q} bullet={bulletText.get(q.bulletId) ?? ''} onSet={(p) => setQ(q.key, p)} />)}
              {g.needsNumbers && (
                <div class="row">
                  <button class="ghost" disabled={!ai?.key} title={ai?.key ? '' : NO_KEY} onClick={() => addAiQuestions(g.id)}>Fragen zu Stichpunkten ohne Zahl erzeugen (KI)</button>
                  {gen[g.id] && <span class={gen[g.id].startsWith('Fehler') ? 'error' : 'muted'}>{gen[g.id]}</span>}
                </div>
              )}
            </div>
          ))}
          {!ai?.key && <p class="muted">{NO_KEY}</p>}
        </>
      )}

      {step === 2 && (
        <>
          <p class="muted">Claude setzt deine Antworten in den Satz ein. Zahlen, die nicht von dir stammen, werden abgelehnt. Nichts wird ohne „Übernehmen“ geändert.</p>
          {!ready.length && <p>Noch keine beantworteten Fragen – zuerst ② Fragen.</p>}
          {ready.map((bid) => (
            <div class="arow" key={bid}>
              <div class="muted">{groups.find((g) => g.bullets.some((b) => b.id === bid))?.label}</div>
              <div><b>Bisher:</b> {bulletText.get(bid)}</div>
              <ul>{answersFor(bid).map((q) => <li>{q.question}: {q.state === 'unknown' ? 'weiß ich nicht' : q.answer}</li>)}</ul>
              <Suggest
                disabled={ai?.key ? '' : NO_KEY}
                run={() => {
                  const owner = groups.find((g) => g.bullets.some((b) => b.id === bid))!;
                  return suggestBullet(ai!, { context: contextOf(owner.id), text: bulletText.get(bid) ?? '', answers: answersFor(bid).map((q) => ({ question: q.question, placeholder: q.placeholder, answer: q.state === 'unknown' ? 'unbekannt' : q.answer ?? '' })), keywords });
                }}
                onAccept={(t) => acceptBullet(bid, t)}
              />
            </div>
          ))}
          {themes.length > 0 && (
            <div class="arow">
              <b>Kurzprofile: {themes.map((t) => t.name).join(', ')}</b>
              {m.summaries.map((s, i) => (
                <div class="arow" key={s.id}>
                  <div class="muted">{s.label}</div>
                  <div><b>Bisher:</b> {s.text}</div>
                  <Suggest disabled={ai?.key ? '' : NO_KEY} run={() => suggestSummary(ai!, { text: s.text, themes, facts, keywords })} onAccept={(t) => update((x) => (x.summaries[i].text = t))} />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {step === 4 && (
        <>
          <ul class="list">{checks.map((c) => <li class="arow">{c.ok ? '✓' : '✗'} {c.label}</li>)}</ul>
          <p><b>{open.length ? `${open.length} von ${checks.length} Prüfungen offen – Details unter ① Stand.` : '✓ Master abgeschlossen.'}</b></p>
          <p class="muted">Änderungen am Master werden automatisch gespeichert.</p>
        </>
      )}
    </div>
  );
}

const val = (e: Event) => (e.target as HTMLInputElement).value;

function QuestionRow({ q, bullet, onSet }: { q: CvQuestion; bullet: string; onSet: (p: Partial<CvQuestion>) => void }) {
  const [v, setV] = useState(q.answer ?? '');
  const yesno = q.question.trim().endsWith('?');
  const answered = q.state === 'answered' || q.state === 'unknown';
  return (
    <div class="arow">
      <div class="muted">„{bullet.length > 110 ? bullet.slice(0, 110) + '…' : bullet}“</div>
      <div><b>{q.question}</b>{q.state === 'later' && <span class="muted"> · auf später verschoben</span>}</div>
      {q.hint && <div class="muted">Wo finden: {q.hint}</div>}
      {answered ? (
        <div class="row"><span>✓ {q.state === 'unknown' ? 'weiß ich nicht' : q.answer}</span><button class="ghost" onClick={() => onSet({ state: 'open' })}>Ändern</button></div>
      ) : (
        <div class="row">
          <input value={v} onInput={(e) => setV(val(e))} placeholder={yesno ? 'ja, nein oder eigener Text' : 'Wert, z. B. 12 oder ca. 12'} />
          <button onClick={() => v.trim() && onSet({ answer: v.trim(), state: 'answered' })}>Speichern</button>
          {yesno && <><button class="ghost" onClick={() => onSet({ answer: 'ja', state: 'answered' })}>Ja</button><button class="ghost" onClick={() => onSet({ answer: 'nein', state: 'answered' })}>Nein</button></>}
          <button class="ghost" onClick={() => onSet({ answer: undefined, state: 'unknown' })}>Weiß ich nicht</button>
          {q.state !== 'later' && <button class="ghost" onClick={() => onSet({ state: 'later' })}>Später</button>}
        </div>
      )}
    </div>
  );
}

function Suggest({ run, onAccept, disabled }: { run: () => Promise<Suggestion>; onAccept: (text: string) => void; disabled: string }) {
  const [s, setS] = useState<Suggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      setS(await run());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!s)
    return (
      <div class="row">
        <button disabled={busy || !!disabled} title={disabled} onClick={go}>{busy ? 'Claude formuliert …' : 'Vorschlag erzeugen'}</button>
        {err && <span class="error">{err}</span>}
      </div>
    );
  return (
    <div>
      <label>Vorschlag (bearbeitbar)<textarea rows={3} value={s.text} onInput={(e) => setS({ ...s, text: (e.target as HTMLTextAreaElement).value })} /></label>
      {s.note && <div class="muted">{s.note}</div>}
      <div class="row">
        <button onClick={() => (onAccept(s.text), setS(null))}>Übernehmen</button>
        <button class="ghost" onClick={() => setS(null)}>Verwerfen</button>
        <button class="ghost" disabled={busy} onClick={go}>{busy ? 'Claude formuliert …' : 'Neu erzeugen'}</button>
      </div>
      {err && <span class="error">{err}</span>}
    </div>
  );
}
