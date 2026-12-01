# Recherche: Bestehende Lösungen & Erkenntnisse (Stand 2026-12-01)

> Quellen sind überwiegend Vendor-Blogs/Ratgeber. Aussagen mit ⚠ sind unbestätigt oder widersprüchlich. Vor dem Einbau prüfen.

## 1. Open-Source-Bewerbungstracker

| Projekt | Eckdaten | Lernwert für uns |
|---|---|---|
| [JobSync](https://github.com/Gsync/jobsync) | Self-hosted, Next.js + SQLite, KI-Funktionen, MIT, ~100 Stars | Datenmodell, KI-Integration; aber braucht Server → **nicht** Pages-tauglich |
| [jlog](https://github.com/brgv-code/jlog) | Cloudflare-Stack + Chrome-Extension, die Anzeigen von LinkedIn/Greenhouse/Lever erfasst | Idee **Job-Clipper** (Bookmarklet statt Extension möglich) |
| [OSApplyTrack](https://awesome.ecosyste.ms/projects/github.com%2Fcryptojones%2Fosapplytrack) | Stufen Lead → Offer, Suchkriterien, Firmen-Blacklist | Blacklist/No-Go-Firmen |
| [Job Application Manager](https://alternativeto.net/software/job-application-manager/about) | React+TS, Dashboard, Interview-Journal, MIT | Nahe an unserem Stack |
| [ShortList](https://alternativeto.net/software/shortlist/about/), [Trackr](https://www.producthunt.com/products/trackr-7), [job-tracker](https://github.com/fergus/job-tracker) | Kleinere Kanban-Tracker | UI-Muster |

**Fazit:** Es gibt viele Tracker, aber fast alle brauchen Server/Docker. Eine **rein statische, local-first, deutschsprachige** Lösung mit Qualitätsfokus auf die Unterlagen ist eine echte Lücke. Wir bauen den Tracker schlank selbst und **übernehmen Standards** (JSON Resume, Kanban-Phasen) statt Neuerfindung.

## 2. Lebenslauf-Builder & Standards

- **[Reactive Resume](https://github.com/AmruthPillai/Reactive-Resume)** (MIT): privat, Live-Vorschau, Drag&Drop, Export PDF/JSON/DOCX, Import LinkedIn/JSON Resume, eigener KI-Provider, in-browser ATS-Check ([Doku](https://docs.rxresu.me/use-cases/privacy-focused-resume-builder)). → Funktionsvorbild; *Option:* verlinken/nutzen statt neu bauen, wenn der Builder reicht.
- **[JSON Resume](https://jsonresume.org/)** (Schema 1.0.0, [227 Themes](https://jsonresume.org/themes/)): offener Standard für CV-Daten. → **Unser Master-CV nutzt dieses Schema (+ eigene Erweiterungen für Tags/Erfolge)**: Import/Export & Theme-Ökosystem gratis.
- **[RenderCV](https://github.com/rendercv/rendercv)**: YAML → saubere PDFs (Typst), Themes; [Konverter](https://jsonresume.org/getting-started) von JSON Resume vorhanden. → Gute Typografie-Referenz; läuft aber lokal in Python, nicht im Browser.
- **[Resume Matcher](https://github.com/srbhr/resume-matcher)** (Apache-2.0): CV ↔ Anzeige, Match-Score, Keyword-Highlighting, Verbesserungsvorschläge, Anschreiben, Interview-Prep; Ollama/OpenAI/Anthropic. → **Funktionsvorbild für Score/Gap-Analyse.**

## 3. Kommerzielle Tools (Funktionsvorbilder)

Quellen: [Huntr vs Teal](https://huntr.co/blog/huntr-vs-teal), [Vergleich](https://bestjobsearchapps.com/articles/en/teal-vs-huntr-vs-simplify-pros-and-cons), [Teal vs Simplify](https://blog.scale.jobs/teal-vs-simplify-job-tracker-comparison). (Vendor-Aussagen ⚠)

- **Huntr:** Kanban, Job-Clipper, Kontakte/Interviews, Metriken – „Speed & Visibility“.
- **Teal:** Tracker + Resume-Builder, pro Job eigene CV-Version, Keyword-Finder, Match-Score.
- **Simplify:** Autofill von Formularen, Job-Tracker, kostenloser ATS-Scanner.
- **Careerflow:** LinkedIn-Hilfe, Mock-Interviews, Netzwerk-Tracker.
- Preise grob 29–40 $/Monat ⚠ → Argument für eigenes, kostenloses Tool.

**Übernehmen:** Job-Clipper, CV-Version je Bewerbung, Keyword-Match, Netzwerk-/Kontakt-Tracker. **Nicht übernehmen:** Autofill (Browser-Extension nötig, hohes Risiko/Wartung).

## 4. Jobdaten für Deutschland

- **Bundesagentur Jobsuche-API** (inoffiziell dokumentiert: [bundesAPI/jobsuche-api](https://github.com/bundesAPI/jobsuche-api); Endpunkt `/pc/v4/jobs`, Header `X-API-Key: jobboerse-jobsuche`). ⚠ Einzelne Quellen sprechen von Bearer-Token/OAuth → **Spike nötig**. ⚠ **CORS aus dem Browser ungeklärt** – Test in Phase 3. Fallback: Deep-Links + Anzeigentext einfügen.
- Kein offizielles Scraping der Portale (AGB-Risiko) – nur Links, API, manuelles Einfügen/Bookmarklet.

## 5. Bewerbungsunterlagen – Best Practices

**Anschreiben (DIN 5008)** – [Karrierebibel](https://karrierebibel.de/bewerbung-din-5008/), [Randstad](https://www.randstad.de/karriere/bewerbungsratgeber/anschreiben-bewerbung/), [Uni Kassel](https://www.uni-kassel.de/uni/studium/kontakt-und-beratung/servicestellen/career-service/bewerbungstipps/anschreiben)
- DIN 5008 ist **keine Pflicht**, wirkt aber professionell (v. a. kaufmännisch/juristisch).
- Max. 1 Seite; Briefkopf ≤ 7 Zeilen; Betreff ~2 Leerzeilen unter dem Datum.
- Persönliche Anrede statt „Sehr geehrte Damen und Herren“. Zeilenabstand 1,0–1,15 (⚠ Quellen uneinig).
- Aufbau: Einstieg mit Bezug → Nutzen/Belege → Firmenbezug → Abschluss.

**Lebenslauf** – [Karrierebibel](https://karrierebibel.de/lebenslauf/), [Enhancv](https://enhancv.com/de/blog/lebenslauf-auf-deutsch/)
- Tabellarisch, antichronologisch, 1–2 Seiten (bis 3 bei langer Erfahrung).
- Foto **freiwillig** (AGG); Pflicht darf es nicht sein → Foto im Template optional.

**ATS / Parsing** – [Teal](https://www.tealhq.com/post/resume-parsing), [Simplify](https://simplify.jobs/blog/how-to-write-ats-resume-2026), [Karrierebibel ATS](https://karrierebibel.de/?p=178200)
- Einspaltig, Standard-Überschriften, keine Tabellen/Grafiken, Text-PDF.
- Keywords der Anzeige wörtlich spiegeln, im Kontext von Erfolgen; Abkürzungen einmal ausschreiben.
- ⚠ Ob ATS wirklich automatisch ablehnen, ist strittig → Keyword-Abdeckung als *Hinweis*, nicht als Absolutwert.
- Tippfehler wiegen schwer (ATS korrigiert nicht).

**Technik/Dateien** – [StepStone](https://www.stepstone.de/magazin/artikel/bewerbungsunterlagen-pdf)
- Alles in **einer** PDF, wenn nicht anders verlangt; Größe typisch ≤ 3–5 MB (⚠ Quellen 3–10 MB) → Hinweis/Warnung im Tool; Scans komprimieren.
- Dateiname z. B. `Lebenslauf_Vorname_Nachname_Rolle.pdf`.

## 6. Strategie: „die richtigen Jobs“

[Gallup](https://news.gallup.com/businessjournal/106957/Personal-Connections-Still-Matter.aspx), [Glassdoor](https://www.glassdoor.com/research/interview-sources/), [SHRM/BCG](https://shrm.org/topics-tools/news/talent-acquisition/internet-primary-resource-job-seekers-worldwide)
- Empfehlungen/direkter Kontakt schlagen kalte Online-Bewerbungen (BCG-Studie: ca. 6 Bewerbungen per Referral vs. 15 über Portale bis zum Job). Genaue Prozentzahlen (70–80 %, 9–10×) ⚠ ohne Primärquelle.
- **Konsequenz fürs Tool:** Netzwerk-/Kontakt-Tracker, „Wer kennt jemanden bei Firma X?“, Initiativ-Pipeline und Zielfirmenliste gleichwertig zu Portal-Jobs.

## 7. Technik-Bausteine

- **Local-first:** [Smashing: Architecture of Local-First](https://smashingmagazine.com/2026/05/architecture-local-first-web-development/), [Dexie](https://dexie.org/). Dexie Cloud = gehosteter Dienst, **nicht** nötig/gewünscht.
- **Backup/Sync ohne Server:** AES-GCM-verschlüsselte Datei (Web Crypto) + [File System Access API](https://developer.chrome.com/articles/file-system-access/) (nur Chromium; Firefox/Safari ⚠ nicht) mit Download-Fallback (z. B. `browser-fs-access`).
- **KI im Browser (BYOK):** [Anthropic erlaubt CORS](https://simonwillison.net/2024/Aug/23/anthropic-dangerous-direct-browser-access) per Header `anthropic-dangerous-direct-browser-access: true`; Key liegt beim Nutzer im Browser → nur für eigenen Gebrauch, klarer Hinweis. ⚠ Aktuellen Stand in Doku prüfen. Alternative: Ollama lokal.
- **Rechtschreibung:** [LanguageTool Public API](https://dev.languagetool.org/public-http-api): Free 20 Req/min, 20.000 Zeichen/Request; ⚠ CORS der Public-API ungeklärt → testen; Fallback Browser-Spellcheck oder Self-Host (`--allow-origin`).

## 8. Konsequenzen für den Plan

1. **Master-CV im JSON-Resume-Format** (+ Erweiterungen) → Import/Export & Themes.
2. **Kein eigener Builder von Null:** Templates minimal (ATS-sicher, Druck-CSS), ggf. Reactive-Resume-Import/-Export.
3. **Score/Gap-Analyse** nach Vorbild Resume Matcher, regelbasiert (ohne KI) + optional KI.
4. **Job-Clipper als Bookmarklet** + Textfeld-Import statt Browser-Extension.
5. **Netzwerk/Referral-Tracking** als Kernfunktion (stärkster Hebel für „richtige Jobs“).
6. **Spikes vor Phase 3/5:** BA-API (Auth + CORS), LanguageTool (CORS), Anthropic-Browserzugriff.
7. **Pre-Flight-Checks** konkret: 1 Seite Anschreiben, Anrede persönlich, Firmenname geprüft, PDF-Größe, einspaltig/Text-PDF, Dateiname.
