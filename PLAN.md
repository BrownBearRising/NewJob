# Bewerbungs-Manager – Projektplan (v0.1, Entwurf)

> Status: Entwurf zum gemeinsamen Durchgehen. Offene Entscheidungen sind mit **[ENTSCHEIDUNG]** markiert.

## 1. Ziele

1. **Die richtigen Jobs finden** – gezielte Suche, Bewertung nach Passung, Aussortieren des Rests.
2. **Perfekte schriftliche Bewerbung** – maßgeschneiderter Lebenslauf + Anschreiben pro Stelle, ATS-tauglich, formal korrekt (DIN 5008), fehlerfrei.
3. **Überblick & Disziplin** – jede Bewerbung mit Status, Fristen, Nachfass-Terminen, Dokumentenstand.
4. **Lernen aus Daten** – Rücklaufquoten, welche Version/Quelle funktioniert.

**Nicht-Ziele (v1):** Automatisches Massenbewerben, Scraping gegen AGB, Multi-User/Accounts, eigenes Backend.

## 2. Leitprinzipien

- **Local-first & privat:** Bewerbungsdaten sind sensibel. Alles bleibt im Browser (IndexedDB). Es werden *keine* persönlichen Daten ins (öffentliche) GitHub-Repo committet.
- **Statisch hostbar:** GitHub Pages = nur statische Dateien, kein Server. Jede Funktion muss clientseitig laufen.
- **Qualität vor Quantität:** Das Tool fördert wenige, gut passende Bewerbungen (Score, Checklisten, Pflicht-Review vor „Versendet“).
- **Datenbesitz:** Jederzeit Export (JSON/CSV/Markdown), Import, Backup.
- **KI optional:** Alles nützlich ohne KI; KI ist Beschleuniger (eigener API-Key, lokal gespeichert).
- **DSGVO-bewusst:** Keine Tracker, keine Fremd-CDNs zur Laufzeit, Daten verlassen das Gerät nur auf ausdrückliche Aktion.

## 3. Architektur (bewährt & modern)

| Bereich | Wahl | Begründung |
|---|---|---|
| Sprache | TypeScript | Typsicherheit bei komplexem Datenmodell |
| Framework | **Preact** (oder React) + Vite | Klein/schnell, riesiges Ökosystem; Alternative: Svelte **[ENTSCHEIDUNG]** |
| Styling | Tailwind CSS (oder schlankes eigenes CSS) | Schnell, konsistent, Dark Mode |
| Speicher | **IndexedDB via Dexie.js** | Strukturierte Daten, Suche, Dateien (Blobs), weit mehr Platz als localStorage |
| Routing | Hash-Router | GitHub Pages kennt kein SPA-Fallback |
| PWA | Service Worker + Manifest | Offline nutzbar, installierbar |
| PDF | Druck-CSS (`@page`, A4) + optional `pdf-lib` | Saubere, textbasierte (ATS-lesbare) PDFs |
| Validierung | Zod | Import/Export & Formulare |
| Tests | Vitest (Unit), Playwright (E2E) | Verlässlich bei Refactoring |
| CI/CD | GitHub Actions → `gh-pages` Deploy | Automatisch bei Push auf `main` |
| Qualität | ESLint, Prettier, Lighthouse CI | Accessibility/Performance |
| i18n | Deutsch zuerst, Struktur für EN vorbereitet | Bewerbungen ggf. zweisprachig |

**Datenhaltung & Sync (ohne Backend):**
1. Standard: IndexedDB im Browser.
2. **Verschlüsseltes Backup** (Web Crypto, AES-GCM, Passphrase) als Datei → Export/Import.
3. Optional: **File System Access API** (Auto-Speichern in eine Datei, z. B. in Cloud-Ordner; Chromium).
4. Optional später: Sync in ein **privates** GitHub-Repo/Gist per Token (nur verschlüsselt).

**[ENTSCHEIDUNG]** Ist dein Repo öffentlich? (Code ja, Daten nie – das Tool ist generisch, Daten liegen nur bei dir.)

## 4. Datenmodell (Kern)

- **Profil:** Kontakt, Zielrollen, Gehaltsrahmen, Ort/Pendeln/Remote, Sprachen, Verfügbarkeit, No-Gos.
- **Bausteine („Master-CV“):** Stationen, Projekte, Erfolge (quantifiziert), Skills, Ausbildung, Zertifikate – jeweils getaggt, damit pro Bewerbung passend zusammengestellt wird.
- **Stelle (Job):** Titel, Firma, Link, Anzeigentext (Volltext gespeichert, da Anzeigen verschwinden), Ort, Typ, Gehalt, Quelle, Frist, Kontaktperson, Notizen.
- **Bewerbung:** Verknüpfung Job ↔ Dokumentversionen, Status, Verlauf (Timeline), Termine, Nachfass-Datum, Ergebnis.
- **Dokument:** CV-Variante, Anschreiben, Zeugnisse (Blob), Version/Datum.
- **Firma:** Recherche-Notizen, Kultur, Kontakte, Bewertungen (kununu etc. als Link/Notiz).
- **Kontakt/Netzwerk:** Person, Firma, letzte Interaktion.
- **Interview:** Termin, Typ, Vorbereitung, Fragen, Feedback.
- **Schema-Version + Migrationen** von Anfang an.

## 5. Funktionsumfang

### 5.1 Jobs finden & bewerten
- **Suchprofil:** Rollen, Keywords, Ausschluss-Keywords, Ort/Radius, Remote, Gehalt.
- **Quellen-Hub:** vorkonfigurierte Deep-Links (Bundesagentur Jobsuche, StepStone, LinkedIn, Indeed, XING, Karriereseiten, branchenspezifische Portale) – ein Klick öffnet die Suche mit deinen Parametern.
- **Bundesagentur-Jobsuche-API** (öffentlich, deutschsprachiger Markt): direkte Suche im Tool, sofern CORS/Zugriff vom Browser funktioniert (**Prüfung in Phase 3**; sonst Fallback: Deep-Link + Import per Kopieren).
- **Schnell-Erfassung:** URL/Anzeigentext einfügen → Felder werden extrahiert (regelbasiert, optional KI).
- **Passungs-Score (0–100):** Pflicht-Skills, Nice-to-have, Ort, Gehalt, Seniorität, No-Gos – nachvollziehbar (Aufschlüsselung statt Blackbox).
- **Keyword-/Gap-Analyse:** Anzeige ↔ dein Profil: was fehlt, was betonen?
- **Red-Flag-Checkliste:** (Dauerausschreibung, unklare Aufgaben, Gehaltstransparenz …).
- **Triage:** Inbox → „Interessant“ → „Bewerben“ / „Verwerfen“ (mit Grund, für Lernen).

### 5.2 Perfekte schriftliche Bewerbung
- **Master-CV + Varianten:** pro Job Bausteine auswählen/umordnen; Live-Vorschau.
- **Templates:** schlichte, ATS-freundliche Layouts (einspaltig, echte Text-PDFs, Standard-Überschriften), 2–3 Designs; deutscher Standard-Lebenslauf (tabellarisch, antichronologisch).
- **Anschreiben-Editor:** DIN 5008 Formatierung, Struktur-Leitfaden (Einstieg mit Bezug → Nutzen für Firma → Belege → Abschluss), Länge/Zeichenlimit, Ansprechperson-Anrede.
- **Qualitätschecks (Pre-Flight):** Rechtschreibung (Browser/LanguageTool optional), Floskel-Detektor, Passiv/Länge, Firmenname/Ansprechperson korrekt (typischer Copy-Paste-Fehler!), Keyword-Abdeckung, Dateiname-Konvention (`Nachname_Vorname_Lebenslauf.pdf`), PDF-Größe.
- **KI-Assistent (optional, eigener Key):** Entwurf, Umformulieren, Kürzen, Tonalität, Erfolgs-Quantifizierung, Gap-Hinweise. Regel: *Du bleibst Autor; KI schlägt vor, nichts wird automatisch übernommen*; keine erfundenen Fakten (Prompt-Guardrails + Diff-Ansicht).
- **Export:** PDF (Druck), DOCX optional, Bewerbungsmappe als ZIP/Gesamt-PDF (Anschreiben + CV + Zeugnisse).
- **Versionierung:** Welche Version ging an welche Firma – unveränderlich nach „Versendet“.

### 5.3 Bewerbungen verwalten
- **Kanban-Board:** Inbox · Vorbereitung · Versendet · Rückmeldung · Interview · Angebot · Abgelehnt/Zurückgezogen.
- **Tabellen- & Kalenderansicht**, Filter, Suche, Tags.
- **Erinnerungen:** Fristen, Nachfassen nach X Tagen, Interviewtermine – In-App-Dashboard „Heute fällig“ + `.ics`-Export (Kalender-Import) + optional Browser-Notifications.
- **E-Mail-Vorlagen:** Initiativ, Nachfassen, Dank nach Interview, Absage, Gehaltsverhandlung.
- **Timeline pro Bewerbung** (Kontakte, Mails, Telefonate, Notizen).
- **Interview-Vorbereitung:** Firmenrecherche-Vorlage, STAR-Geschichten aus Erfolgs-Bausteinen, Fragenkatalog, eigene Fragen an die Firma, Nachbereitung.
- **Gehalt/Angebot-Vergleich:** Brutto/Netto-Überschlag, Benefits, Gewichtung.

### 5.4 Auswertung
- Funnel (Versendet → Rückmeldung → Interview → Angebot), Quote nach Quelle/CV-Version/Rolle, Durchlaufzeiten, Wochenziele (z. B. 5 qualitative Bewerbungen).
- Absagegründe & Muster.

### 5.5 Querschnitt
- Dark/Light, responsiv (Handy zum schnellen Erfassen), Tastaturkürzel, Barrierefreiheit (WCAG AA), Undo, Import/Export, Demo-Daten.

## 6. Phasen (Schritt für Schritt)

| Phase | Inhalt | Ergebnis |
|---|---|---|
| **0 – Klärung** | Zielrolle(n), Branche, Region, Sprache(n), Repo-Sichtbarkeit, KI ja/nein | Dieses Dokument final |
| **1 – Fundament** | Vite+TS-Setup, Dexie, Routing, Layout, GitHub-Actions-Deploy, Export/Import | Leere App live auf Pages |
| **2 – Tracker (MVP)** | Jobs & Bewerbungen, Kanban/Tabelle, Statuslogik, Erinnerungen, Dashboard | Nutzbar für den Alltag |
| **3 – Jobfindung** | Suchprofil, Quellen-Hub, Schnellerfassung, Score, Gap-Analyse, ggf. BA-API | Bessere Trefferquote |
| **4 – Dokumente** | Master-CV, Varianten, Templates, Anschreiben-Editor, PDF-Export, Pre-Flight-Checks | Perfekte Unterlagen |
| **5 – KI (optional)** | Entwurf/Optimierung mit eigenem Key, Guardrails | Schneller + besser |
| **6 – Interview & Analytics** | Vorbereitung, E-Mail-Vorlagen, Statistiken | Abschluss-Qualität |
| **7 – Härtung** | Verschlüsseltes Backup, PWA offline, A11y, Tests, Doku | Stabil & langlebig |

Jede Phase endet mit: lauffähiger Stand auf GitHub Pages + kurzer Review mit dir.

## 7. Risiken & Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Datenverlust (Browser leeren) | Auto-Backup-Erinnerung, Export, Datei-Sync |
| Persönliche Daten im öffentlichen Repo | Daten nie im Repo; `.gitignore`; Hinweis im Tool |
| CORS bei Job-APIs | Deep-Links/Import als Fallback; kein eigener Proxy in v1 |
| Scraping/AGB-Verstöße | Nur offizielle APIs & Deep-Links |
| API-Key im Browser | Nur lokal, klarer Hinweis, optional Passphrase-Verschlüsselung |
| KI erfindet Inhalte | Guardrails, Diff-Ansicht, Pflicht-Review |
| Scope-Creep | Strikte Phasen, MVP zuerst |

## 8. Offene Fragen für Phase 0

1. Zielrolle(n)/Branche/Seniorität? Region & Remote-Wunsch?
2. Sprache der Bewerbungen: nur Deutsch oder auch Englisch?
3. Repo öffentlich oder privat (Pages privat = GitHub Pro/Team nötig)?
4. KI-Unterstützung gewünscht (eigener Anthropic-API-Key) oder erst ohne?
5. Gerätenutzung: Desktop, Handy oder beides? Mehrere Geräte → Sync-Bedarf?
6. Vorhandene Unterlagen (CV, Anschreiben) als Ausgangsbasis?
7. Framework-Präferenz (Preact/React/Svelte) oder Vorgabe „einfach, wartbar“?
8. Design: eher nüchtern-professionell oder auffälliger?
