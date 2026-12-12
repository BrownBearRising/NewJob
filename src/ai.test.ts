import { describe, expect, it, vi } from 'vitest';
import { emptyMaster } from './cv/model';

const created: { opts: any; req: any }[] = [];
let reply: any;
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    opts: any;
    constructor(opts: any) {
      this.opts = opts;
    }
    beta = {
      messages: {
        create: async (req: any) => (created.push({ opts: this.opts, req }), reply),
        parse: async (req: any) => (created.push({ opts: this.opts, req }), reply),
      },
    };
  },
}));
vi.mock('@anthropic-ai/sdk/helpers/beta/json-schema.mjs', () => ({ betaJSONSchemaOutputFormat: (schema: unknown) => ({ type: 'json_schema', schema }) }));

const { assessKeywords, screenCv, draftActivity, followUp, generateQuestions, rateJob, reviewBlock, tailorVariant, suggestBullet, suggestSummary, testAi } = await import('./ai');
const cfg = { key: 'sk-ant-test', model: 'claude-opus-5-5' };
const last = () => created[created.length - 1].req;

describe('testAi', () => {
  it('ruft Claude aus dem Browser mit eigenem Key und gewähltem Modell auf', async () => {
    reply = { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Verbunden' }], stop_reason: 'end_turn' };
    expect(await testAi({ key: 'sk-ant-test', model: 'claude-sonnet-5-5' })).toBe('Verbunden');
    expect(created[0].opts).toMatchObject({ apiKey: 'sk-ant-test', dangerouslyAllowBrowser: true });
    expect(created[0].req.model).toBe('claude-sonnet-5-5');
  });

  it('meldet den Abbruchgrund, wenn kein Text kommt', async () => {
    reply = { content: [], stop_reason: 'refusal' };
    expect(await testAi({ key: 'k', model: 'claude-opus-5-5' })).toContain('refusal');
  });
});

describe('generateQuestions', () => {
  it('schickt Stichpunkte mit ID und festem JSON-Format, behält nur Fragen zu bekannten Stichpunkten', async () => {
    reply = { parsed_output: { questions: [{ bulletId: 'b1', question: 'Wie viele Funktionen?', hint: 'Codebeamer' }, { bulletId: 'xx', question: 'erfunden', hint: '' }] }, stop_reason: 'end_turn' };
    const q = await generateQuestions(cfg, 'Ingenieur | Vorher AG', [{ id: 'b1', text: 'HMI-Spezifikation erstellt.' }]);
    expect(q).toEqual([{ bulletId: 'b1', question: 'Wie viele Funktionen?', hint: 'Codebeamer' }]);
    expect(last().output_config.format.type).toBe('json_schema');
    expect(last().messages[0].content).toContain('[b1] HMI-Spezifikation erstellt.');
  });

  it('wirft bei unauswertbarer Antwort', async () => {
    reply = { parsed_output: null, stop_reason: 'max_tokens' };
    await expect(generateQuestions(cfg, 'X', [{ id: 'b1', text: 't' }])).rejects.toThrow('max_tokens');
  });
});

describe('suggestBullet', () => {
  const input = { context: 'Testmanager | Jetzt GmbH', text: 'Abstimmung mit [c: Anzahl Fachbereiche] Fachbereichen.', answers: [{ question: 'Anzahl Fachbereiche', placeholder: '[c: Anzahl Fachbereiche]', answer: 'ca. 4' }], keywords: ['Stakeholder'] };

  it('liefert den Vorschlag, wenn alle Zahlen aus Text oder Antworten stammen', async () => {
    reply = { parsed_output: { text: 'Abstimmung mit ca. 4 Fachbereichen.', note: 'Zahl eingesetzt.' }, stop_reason: 'end_turn' };
    expect(await suggestBullet(cfg, input)).toEqual({ text: 'Abstimmung mit ca. 4 Fachbereichen.', note: 'Zahl eingesetzt.' });
    expect(last().messages[0].content).toContain('ca. 4');
    expect(last().messages[0].content).toContain('Stakeholder');
  });

  it('Kurzprofil: Zahlen aus den Fakten sind erlaubt, andere nicht', async () => {
    const s = { text: 'Testmanager mit mehrjähriger Erfahrung.', themes: [{ name: 'Mehrjährige Berufserfahrung', wording: 'Jahre nennen' }], facts: ['Berufserfahrung seit 09/2017, also 9 Jahre'], keywords: [] };
    reply = { parsed_output: { text: 'Testmanager mit 9 Jahren Berufserfahrung.', note: 'Jahre ergänzt.' }, stop_reason: 'end_turn' };
    expect((await suggestSummary(cfg, s)).text).toContain('9 Jahren');
    reply = { parsed_output: { text: 'Testmanager mit 10 Jahren Berufserfahrung.', note: '' }, stop_reason: 'end_turn' };
    expect(await suggestSummary(cfg, s)).toMatchObject({ text: 'Testmanager mit 10 Jahren Berufserfahrung.', warning: expect.stringContaining('10') });
  });

  it('zeigt Vorschläge mit fremden Zahlen trotzdem, aber mit Warnung', async () => {
    reply = { parsed_output: { text: 'Abstimmung mit 4 Fachbereichen; Aufwand −30 %.', note: '' }, stop_reason: 'end_turn' };
    const s = await suggestBullet(cfg, input);
    expect(s.text).toBe('Abstimmung mit 4 Fachbereichen; Aufwand −30 %.');
    expect(s.warning).toContain('30');
    expect(s.warning).not.toContain('4');
  });
});

describe('④ Neues', () => {
  const targets = [{ id: 'x1', label: 'Testmanager | Jetzt GmbH' }, { id: 'p1', label: 'HiL-Strategie' }];

  it('followUp: höchstens 3 Nachfragen', async () => {
    reply = { parsed_output: { questions: ['a?', 'b?', 'c?', 'd?'] }, stop_reason: 'end_turn' };
    expect(await followUp(cfg, 'Neues Testkonzept eingeführt')).toEqual(['a?', 'b?', 'c?']);
    expect(last().messages[0].content).toContain('Neues Testkonzept eingeführt');
  });

  it('draftActivity: übernimmt bekanntes Ziel, ersetzt unbekanntes durch „neu“, prüft Zahlen', async () => {
    const input = { activity: 'Testkonzept für 3 Steuergeräte eingeführt', answers: [{ question: 'Ergebnis?', answer: 'ca. 20 % weniger Rückfragen' }], targets, keywords: ['Teststrategie'] };
    reply = { parsed_output: { targetId: 'p1', newProject: { title: '', role: '', context: '' }, text: 'Testkonzept für 3 Steuergeräte eingeführt; ca. 20 % weniger Rückfragen.', keywords: ['Teststrategie'], note: '' }, stop_reason: 'end_turn' };
    expect(await draftActivity(cfg, input)).toMatchObject({ targetId: 'p1', text: expect.stringContaining('20 %') });
    expect(last().messages[0].content).toContain('[p1] HiL-Strategie');

    reply = { parsed_output: { targetId: 'erfunden', newProject: { title: 'Neu', role: 'R', context: 'C' }, text: 'Testkonzept für 3 Steuergeräte.', keywords: [], note: '' }, stop_reason: 'end_turn' };
    expect((await draftActivity(cfg, input)).targetId).toBe('new');

    reply = { parsed_output: { targetId: 'x1', newProject: { title: '', role: '', context: '' }, text: 'Testkonzept für 5 Steuergeräte.', keywords: [], note: '' }, stop_reason: 'end_turn' };
    expect(await draftActivity(cfg, input)).toMatchObject({ text: 'Testkonzept für 5 Steuergeräte.', warning: expect.stringContaining('5') });
  });
});

describe('reviewBlock (Claude fragen im Editor)', () => {
  const input = { kind: 'Kurzprofil', label: 'Testmanager', text: 'Testmanager mit 9 Jahren Erfahrung in HiL-Tests.', instruction: 'kürzer, mehr Teststrategie', keywords: ['Teststrategie'] };

  it('schickt Teil, Text, Anweisung und Schlagwörter und liefert Antwort und Vorschlag', async () => {
    reply = { parsed_output: { answer: 'Gekürzt, Teststrategie vorn.', text: 'Testmanager (9 Jahre) mit Fokus Teststrategie und HiL.' }, stop_reason: 'end_turn' };
    expect(await reviewBlock(cfg, input)).toEqual({ answer: 'Gekürzt, Teststrategie vorn.', text: 'Testmanager (9 Jahre) mit Fokus Teststrategie und HiL.' });
    const content = last().messages[0].content;
    for (const s of ['Kurzprofil: Testmanager', 'HiL-Tests', 'kürzer, mehr Teststrategie', 'Teststrategie']) expect(content).toContain(s);
  });

  it('ohne Anweisung bittet es um eine Empfehlung', async () => {
    reply = { parsed_output: { answer: 'Passt gut.', text: '' }, stop_reason: 'end_turn' };
    expect(await reviewBlock(cfg, { ...input, instruction: ' ' })).toEqual({ answer: 'Passt gut.', text: '' });
    expect(last().messages[0].content).toContain('Empfehlung');
  });

  it('warnt bei Zahlen, die weder im Text noch in der Anweisung stehen', async () => {
    reply = { parsed_output: { answer: '', text: 'Testmanager mit 12 Jahren Erfahrung.' }, stop_reason: 'end_turn' };
    expect((await reviewBlock(cfg, input)).warning).toContain('12');
    reply = { parsed_output: { answer: '', text: 'Testmanager mit 10 Jahren Erfahrung.' }, stop_reason: 'end_turn' };
    expect((await reviewBlock(cfg, { ...input, instruction: 'schreib 10 Jahre' })).warning).toBeUndefined();
  });
});

describe('rateJob (manuelle Stelle bewerten)', () => {
  const job = { title: 'Testmanager KI', company: 'Beispiel AG', location: 'München', description: 'Wir suchen Erfahrung mit HiL und Agentic AI.' };
  const profile = 'Zielrollen: Testmanager\nSkills/Erfahrung: HiL, MCP';

  it('nutzt Radar-Prompt, Profil, Anzeige und das Radar-Modell und wertet die Antwort aus', async () => {
    reply = { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"fit":72,"summary":"Passt gut.","matches":["HiL"],"missing":["ISTQB"],"flags":[],"recommendation":"bewerben"}' }], stop_reason: 'end_turn' };
    expect(await rateJob(cfg, 'claude-sonnet-5-5', profile, job)).toEqual({ fit: 72, summary: 'Passt gut.', matches: ['HiL'], missing: ['ISTQB'], flags: [], recommendation: 'bewerben', model: 'claude-sonnet-5-5' });
    expect(last().model).toBe('claude-sonnet-5-5');
    expect(last().system).toContain('Du bewertest Stellenanzeigen');
    for (const s of ['HiL, MCP', 'Titel: Testmanager KI', 'Firma: Beispiel AG', 'Agentic AI']) expect(last().messages[0].content).toContain(s);
  });

  it('meldet einen Fehler, wenn die Antwort nicht auswertbar ist', async () => {
    reply = { content: [{ type: 'text', text: 'Kann ich nicht sagen.' }], stop_reason: 'max_tokens' };
    await expect(rateJob(cfg, 'claude-sonnet-5-5', profile, job)).rejects.toThrow('max_tokens');
  });
});

describe('tailorVariant (Lebenslauf auf eine Stelle zuschneiden)', () => {
  const m = {
    ...emptyMaster(),
    headline: 'Testmanager',
    summaries: [{ id: 's1', label: 'Test', text: 'Testprofil mit 9 Jahren' }],
    experience: [{ id: 'x1', title: 'Testkoordinator', company: 'Geheim GmbH', place: '', from: '05/2021', to: 'heute', bullets: [{ id: 'b1', text: 'HiL-Tests' }, { id: 'b2', text: 'Webseiten gepflegt' }] }],
    projects: [{ id: 'p1', title: 'Alt', role: 'R', context: '', period: '', bullets: [] }],
    skills: [{ id: 'k1', group: 'KI', items: 'MCP' }],
  };
  const variants = [{ id: 'v1', name: 'Test & Validation', headline: 'Testmanager', summaryId: 's1', hidden: {} }];
  const job = { title: 'Testmanager KI', company: 'IABG', description: 'Wir suchen HiL und MCP.' };

  it('schickt Anzeige und Master ohne Firmennamen, behält nur bekannte IDs und keine ganzen Stationen', async () => {
    reply = { parsed_output: { baseVariantId: 'v1', summaryId: 's1', headline: 'Testmanager HiL & KI', hide: [{ id: 'b2', reason: 'irrelevant' }, { id: 'x1', reason: 'Station' }, { id: 'zz', reason: 'unbekannt' }, { id: 'p1', reason: 'alt' }], keywords: [{ term: 'MCP', supported: true, where: 'Kenntnisse' }], note: 'Passt.' }, stop_reason: 'end_turn' };
    const s = await tailorVariant(cfg, m, variants, job);
    expect(s.hide.map((h) => h.id)).toEqual(['b2', 'p1']);
    expect(s).toMatchObject({ baseVariantId: 'v1', summaryId: 's1', headline: 'Testmanager HiL & KI', note: 'Passt.' });
    expect(s.warning).toBeUndefined();
    const content = last().messages[0].content;
    for (const t of ['Wir suchen HiL und MCP.', '[b2] Webseiten gepflegt', '[v1] Test & Validation', '[s1] Test']) expect(content).toContain(t);
    expect(content).not.toContain('Geheim');
  });

  it('ersetzt unbekannte Variante/Kurzprofil und warnt bei fremden Zahlen in der Titelzeile', async () => {
    reply = { parsed_output: { baseVariantId: 'xx', summaryId: 'yy', headline: 'Testmanager mit 15 Jahren', hide: [], keywords: [], note: '' }, stop_reason: 'end_turn' };
    const s = await tailorVariant(cfg, m, variants, job);
    expect(s).toMatchObject({ baseVariantId: 'v1', summaryId: 's1' });
    expect(s.warning).toContain('15');
  });
});

describe('assessKeywords (fehlende Begriffe bewerten)', () => {
  const m = {
    ...emptyMaster(),
    experience: [{ id: 'x1', title: 'Testkoordinator', company: 'Geheim GmbH', place: '', from: '05/2021', to: 'heute', bullets: [{ id: 'b1', text: 'Testkoordination für HiL' }] }],
    skills: [{ id: 'k1', group: 'Methoden', items: 'Agile' }],
  };
  const item = (o: object) => ({ term: '', verdict: 'drin', reason: 'r', question: '', change: 'none', targetId: '', text: '', ...o });

  it('schickt Begriffe, Anzeige und Master ohne Firmennamen und hält sich an die erlaubten Änderungen', async () => {
    reply = { parsed_output: { items: [
      item({ term: 'Testmanagement', change: 'bullet', targetId: 'b1', text: 'Testmanagement und -koordination für HiL' }),
      item({ term: 'Scrum', verdict: 'frage', change: 'skill', targetId: 'k1', text: 'Scrum', question: 'Hast du mit Scrum gearbeitet?' }),
      item({ term: 'ISTQB', verdict: 'nicht', change: 'skill', targetId: 'k1', text: 'ISTQB' }),
      item({ term: 'CI/CD', verdict: 'ergänzen', change: 'bullet', targetId: 'b1', text: 'CI/CD für HiL' }),
      item({ term: 'V-Modell', change: 'skill', targetId: 'zz', text: 'V-Modell' }),
    ] }, stop_reason: 'end_turn' };
    const r = await assessKeywords(cfg, m, ['Testmanagement', 'Scrum', 'ISTQB', 'CI/CD', 'V-Modell'], 'Anzeige mit Testmanagement');
    expect(r.map((x) => `${x.term}:${x.change}`)).toEqual(['Testmanagement:bullet', 'Scrum:skill', 'ISTQB:none', 'CI/CD:none', 'V-Modell:none']);
    const content = last().messages[0].content;
    for (const t of ['Testmanagement, Scrum, ISTQB', 'Anzeige mit Testmanagement', '[b1] Testkoordination für HiL', '[k1] Methoden: Agile']) expect(content).toContain(t);
    expect(content).not.toContain('Geheim');
  });

  it('warnt bei neuen Zahlen in einem umformulierten Stichpunkt', async () => {
    reply = { parsed_output: { items: [item({ term: 'Testmanagement', change: 'bullet', targetId: 'b1', text: 'Testmanagement für 12 HiL-Systeme' })] }, stop_reason: 'end_turn' };
    expect((await assessKeywords(cfg, m, ['Testmanagement'], ''))[0].warning).toContain('12');
  });
});

describe('screenCv (Bewertung wie ein Recruiter)', () => {
  const cvText = 'Testmanager\nKurzprofil\nTestkoordinator mit 9 Jahren Erfahrung in HiL-Tests.';
  const job = { title: 'Testmanager', company: 'IABG', description: 'Muss: HiL. Muss: ISTQB.' };
  const r = (o: object) => ({ text: 'x', kind: 'muss', knockout: false, status: 'erfüllt', evidence: '', note: '', ...o });

  it('schickt Lebenslauf und Anzeige, prüft Belege und rechnet die Punktzahl selbst', async () => {
    reply = { parsed_output: { requirements: [
      r({ text: 'HiL', evidence: '9 Jahren Erfahrung in HiL-Tests' }),
      r({ text: 'Teamleitung', evidence: 'Leitung von 10 Personen' }),
      r({ text: 'ISTQB', knockout: true, status: 'fehlt' }),
    ], titleFit: { level: 'hoch', note: 'Titel passt' }, strengths: ['HiL'], gaps: ['ISTQB'], advice: 'Bewerben, ISTQB-Plan nennen.' }, stop_reason: 'end_turn' };
    const s = await screenCv(cfg, cvText, job);
    expect(s.requirements.map((x) => x.status)).toEqual(['erfüllt', 'fehlt', 'fehlt']);
    expect(s).toMatchObject({ score: 33, grade: 'D', verdict: 'Einladung unwahrscheinlich', knockouts: ['ISTQB'], titleFit: { level: 'hoch', note: 'Titel passt' }, advice: 'Bewerben, ISTQB-Plan nennen.' });
    for (const t of ['Zeiträumen', 'letzten 3 Jahre', 'Synonyme']) expect(last().system).toContain(t);
    for (const t of ['Testkoordinator mit 9 Jahren', 'Muss: ISTQB.', 'Firma: IABG']) expect(last().messages[0].content).toContain(t);
  });
});
