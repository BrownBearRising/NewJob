import { useEffect, useMemo, useState } from 'preact/hooks';
import { checkLetter, DEFAULT_TEMPLATE, datePlace, fill, letterFileBase, PLACEHOLDER_HELP, salutation, type Letter, type LetterTemplate } from '../cv/letter';
import type { CvVariant, MasterCv } from '../cv/model';
import { useDocs } from '../hooks';
import { list, remove, save } from '../store';
import type { Job } from './Jobs';
import { Sheet } from './Cv';
import { MarkSent } from './MarkSent';

const val = (e: Event) => (e.target as HTMLInputElement).value;
const today = () => new Date().toISOString().slice(0, 10);

export function LetterSheet({ m, l }: { m: MasterCv; l: Letter }) {
  const paras = fill(l.body, l).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <article class="cv-sheet letter-sheet">
      <p class="l-sender"><b>{m.name}</b><br />{[m.city, m.phone, m.email].filter(Boolean).join(' | ')}</p>
      <p class="l-addr">{l.address.split('\n').map((x) => <>{x}<br /></>)}</p>
      <p class="l-date">{datePlace(l)}</p>
      <p class="l-subj"><b>{fill(l.subject, l)}</b></p>
      <p>{salutation(l.contact)}</p>
      {paras.map((p) => <p class="l-par">{p}</p>)}
      <p class="l-close">Mit freundlichen Grüßen</p>
      <p>{m.name}</p>
    </article>
  );
}

export function Letters({ m, jobId }: { m: MasterCv; jobId?: string }) {
  const letters = useDocs<Letter>('letter');
  const jobs = useDocs<Job>('job');
  const variants = useDocs<CvVariant>('cv-variant');
  const [tpl, setTpl] = useState<LetterTemplate>(DEFAULT_TEMPLATE);
  const [sel, setSel] = useState('');
  const [withCv, setWithCv] = useState('');
  const [editTpl, setEditTpl] = useState(false);

  useEffect(() => {
    list<LetterTemplate>('letter-template').then((d) => d[0] && setTpl({ subject: d[0].subject, body: d[0].body }));
  }, []);
  const cur = letters.find((x) => x.id === sel) ?? (jobId ? letters.find((x) => x.jobId === jobId) : letters[0]);
  const forJob = jobs.find((j) => j.id === jobId);
  const curJob = jobs.find((j) => j.id === cur?.jobId);
  useEffect(() => {
    const v = cur?.jobId ? variants.find((x) => x.jobId === cur.jobId) : undefined;
    if (v) setWithCv(v.id);
  }, [cur?.id, variants.length]);
  const patch = (p: Partial<Letter>) => cur && save<Letter>('letter', { ...cur, ...p }, cur.id);
  const setField = (k: string, v: string) => cur && patch({ fields: { ...cur.fields, [k]: v } });

  const create = async (jobId: string) => {
    const j = jobs.find((x) => x.id === jobId);
    const id = await save<Letter>('letter', {
      jobId: j?.id, company: j?.company ?? '', role: j?.title.replace(/\s*\((m|w|d|f|x|\/|\s|\*|all genders?)+\)/gi, '').trim() ?? '',
      contact: '', address: j?.company ?? '', place: m.city, date: today(), subject: tpl.subject, body: tpl.body, fields: {},
    });
    setSel(id);
  };

  const others = useMemo(() => [...new Set([...jobs.map((j) => j.company), ...letters.map((l) => l.company)])], [jobs, letters]);
  const findings = cur ? checkLetter(cur, others) : [];
  const placeholders = cur ? [...new Set([...`${cur.subject}\n${cur.body}`.matchAll(/\{\{\s*([\wÄÖÜäöüß]+)\s*\}\}/g)].map((x) => x[1]))].filter((k) => k !== 'Firma' && k !== 'Stelle') : [];
  const cvVariant = variants.find((v) => v.id === withCv);

  const print = () => {
    if (!cur) return;
    const t = document.title;
    document.title = cvVariant ? `Bewerbung_${m.name.replace(/\s+/g, '_')}_${cur.company.replace(/\s+/g, '_')}` : letterFileBase(m.name, cur.company);
    window.print();
    document.title = t;
  };

  return (
    <div>
      <div class="card no-print">
        <div class="row">
          <select onChange={(e) => { const v = val(e); if (v) void create(v === '_' ? '' : v); (e.target as HTMLSelectElement).value = ''; }}>
            <option value="">+ Neues Anschreiben für …</option>
            <option value="_">(ohne Stelle aus der Liste)</option>
            {jobs.map((j) => <option value={j.id}>{j.company}: {j.title}</option>)}
          </select>
          {letters.length > 0 && (
            <select value={cur?.id ?? ''} onChange={(e) => setSel(val(e))}>{!cur && <option value="">Vorhandenes öffnen …</option>}{letters.map((l) => <option value={l.id}>{l.company || '(ohne Firma)'} – {l.role}</option>)}</select>
          )}
          {cur && <button class="ghost" onClick={() => confirm('Anschreiben löschen?') && remove(cur.id)}>Löschen</button>}
          <button class="ghost" onClick={() => setEditTpl(!editTpl)}>{editTpl ? 'Vorlage schließen' : 'Vorlage bearbeiten'}</button>
        </div>
      </div>

      {editTpl && (
        <div class="card no-print">
          <h2>Vorlage</h2>
          <p class="muted">Platzhalter: {'{{Firma}}'}, {'{{Stelle}}'} und beliebige eigene wie {'{{Einstieg}}'}, {'{{Firmenbezug}}'}. Änderungen gelten für neue Anschreiben.</p>
          <label>Betreff<input value={tpl.subject} onInput={(e) => setTpl({ ...tpl, subject: val(e) })} /></label>
          <label>Text<textarea rows={14} value={tpl.body} onInput={(e) => setTpl({ ...tpl, body: val(e) })} /></label>
          <div class="row"><button onClick={() => save('letter-template', tpl, 'letter-template')}>Vorlage speichern</button><button class="ghost" onClick={() => setTpl(DEFAULT_TEMPLATE)}>Standard</button></div>
        </div>
      )}

      {!cur && !editTpl && (forJob ? <button onClick={() => void create(forJob.id)}>+ Anschreiben für {forJob.company} anlegen</button> : <p class="muted">Noch kein Anschreiben. Oben eine Stelle aus „Bewerbungen“ wählen.</p>)}
      {cur && (
        <>
          <div class="card no-print">
            <div class="row">
              <label>Firma<input value={cur.company} onInput={(e) => patch({ company: val(e) })} /></label>
              <label>Stelle<input value={cur.role} onInput={(e) => patch({ role: val(e) })} /></label>
            </div>
            <div class="row">
              <label>Ansprechperson („Frau …“/„Herr …“)<input value={cur.contact} onInput={(e) => patch({ contact: val(e) })} /></label>
              <label>Ort<input value={cur.place} onInput={(e) => patch({ place: val(e) })} /></label>
              <label>Datum<input type="date" value={cur.date} onInput={(e) => patch({ date: val(e) })} /></label>
            </div>
            <label>Empfängeradresse<textarea rows={3} value={cur.address} onInput={(e) => patch({ address: val(e) })} /></label>
            {placeholders.map((k) => (
              <label>{k}{PLACEHOLDER_HELP[k] && <span class="muted"> – {PLACEHOLDER_HELP[k]}</span>}<textarea rows={2} value={cur.fields[k] ?? ''} onInput={(e) => setField(k, val(e))} /></label>
            ))}
            <details><summary>Text direkt bearbeiten</summary>
              <label>Betreff<input value={cur.subject} onInput={(e) => patch({ subject: val(e) })} /></label>
              <textarea rows={14} value={cur.body} onInput={(e) => patch({ body: val(e) })} />
            </details>
          </div>

          <div class="card no-print">
            <h2>Prüfung</h2>
            <ul>{findings.map((f) => <li class={f.severity === 'warn' ? 'error' : 'muted'}>{f.severity === 'ok' ? '✓' : f.severity === 'warn' ? '⚠' : 'ℹ'} {f.text}</li>)}</ul>
            <label>Lebenslauf mitdrucken (als eine Datei)<select value={withCv} onChange={(e) => setWithCv(val(e))}><option value="">– nur Anschreiben –</option>{variants.map((v) => <option value={v.id}>{v.name}</option>)}</select></label>
            <button onClick={print}>Als PDF drucken/speichern</button>
            {curJob && <MarkSent job={curJob} />}
            <p class="muted">Danach unter „Mappe“ mit Zeugnissen zu einer Datei zusammenführen.</p>
          </div>

          <LetterSheet m={m} l={cur} />
          {cvVariant && <div class="page-break"><Sheet m={m} v={cvVariant} /></div>}
        </>
      )}
    </div>
  );
}

export function Mappe({ m }: { m: MasterCv }) {
  const [files, setFiles] = useState<File[]>([]);
  const [msg, setMsg] = useState('');
  const [company, setCompany] = useState('');
  const total = files.reduce((a, f) => a + f.size, 0);
  const add = (e: Event) => {
    const fs = [...((e.target as HTMLInputElement).files ?? [])].filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    setFiles([...files, ...fs]);
    (e.target as HTMLInputElement).value = '';
  };
  const move = (i: number, d: number) => {
    const n = [...files];
    const [x] = n.splice(i, 1);
    n.splice(Math.max(0, Math.min(n.length, i + d)), 0, x);
    setFiles(n);
  };
  const merge = async () => {
    setMsg('Füge zusammen…');
    try {
      const { PDFDocument } = await import('pdf-lib');
      const out = await PDFDocument.create();
      for (const f of files) {
        const src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
        (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
      }
      out.setTitle(`Bewerbung ${m.name}${company ? ' – ' + company : ''}`);
      out.setAuthor(m.name);
      const bytes = await out.save();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }));
      a.download = `Bewerbung_${m.name.replace(/\s+/g, '_')}${company ? '_' + company.replace(/\s+/g, '_') : ''}.pdf`.replace(/[^\wÄÖÜäöüß_.-]/g, '');
      a.click();
      URL.revokeObjectURL(a.href);
      const mb = bytes.length / 1048576;
      setMsg(`Fertig: ${out.getPageCount()} Seiten, ${mb.toFixed(1)} MB.${mb > 5 ? ' ⚠ Größer als 5 MB – viele Portale begrenzen auf 3–5 MB. Scans vorher verkleinern.' : ''}`);
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message);
    }
  };
  return (
    <div class="card">
      <h2>Bewerbungsmappe (eine PDF)</h2>
      <p class="muted">Reihenfolge: Anschreiben + Lebenslauf (aus „Anschreiben“ als PDF gespeichert), dann Zeugnisse. Die Dateien bleiben auf deinem Gerät und werden nicht gespeichert.</p>
      <label>Firma (für den Dateinamen)<input value={company} onInput={(e) => setCompany(val(e))} /></label>
      <label class="file">PDFs hinzufügen<input type="file" accept="application/pdf,.pdf" multiple onChange={add} /></label>
      <ul class="list">{files.map((f, i) => (
        <li class="arow"><div class="row between"><span>{i + 1}. {f.name}</span><span class="muted">{(f.size / 1048576).toFixed(1)} MB</span></div>
          <div class="row"><button class="ghost" onClick={() => move(i, -1)}>↑</button><button class="ghost" onClick={() => move(i, 1)}>↓</button><button class="ghost" onClick={() => setFiles(files.filter((_, j) => j !== i))}>✕</button></div></li>
      ))}</ul>
      {files.length > 0 && <p class={total > 5 * 1048576 ? 'error' : 'muted'}>Summe {(total / 1048576).toFixed(1)} MB{total > 5 * 1048576 ? ' – vermutlich zu groß für viele Portale (3–5 MB).' : ''}</p>}
      <button disabled={files.length < 1} onClick={merge}>Zusammenführen & herunterladen</button>
      {msg && <p role="status" class={msg.startsWith('Fehler') || msg.includes('⚠') ? 'error' : 'muted'}>{msg}</p>}
    </div>
  );
}
