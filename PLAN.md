# Bewerbungs-Manager – Projektplan (v0.3)

> Status: siehe „Stand der Phasen“ und „Aktuelle Schritte“ in Abschnitt 6 (Stand 2026-12-23). Offene Entscheidungen stehen in `CLAUDE.md` unter „Offene Entscheidungen“.
> Recherche-Grundlage: siehe `RESEARCH.md`. **Priorität: Job-Radar (frische, passende Jobs) → siehe `JOBRADAR.md`.** Lebenslauf-Bewertung & ATS: siehe `CV-GUIDE.md`.

## 0. Getroffene Entscheidungen (Stand 2026-12-01)

| Thema | Entscheidung |
|---|---|
| Sprache | Hauptsächlich Deutsch (UI + Unterlagen); EN-Struktur vorbereitet |
| Repo | **Öffentlich** (nur generischer Code, nie persönliche Daten); Daten-Repo für Sync bleibt **privat**. Passwort-Schutz = **App-Sperre mit Verschlüsselung** (s. unten) |
| KI | **Ja**, optional, eigener API-Key (BYOK), Anthropic zuerst; Ollama später möglich |
| Geräte | Desktop **und** Handy → **Sync nötig** |
| Rollen / Branche / Region | Folgen später (Profil-Daten, beeinflussen die Architektur nicht) |
| Lebenslauf | Wird später geliefert → Import in den Master-CV (JSON-Resume-Format) |

**Passwort-Schutz (App-Sperre):** Ein reines JavaScript-Passwort auf einer statischen Seite versteckt nur die Oberfläche; der Code bleibt öffentlich lesbar und jeder könnte die Sperre umgehen. Echten Schutz bietet nur Verschlüsselung: Die Passphrase leitet per PBKDF2/Argon2 einen Schlüssel ab, der **die lokalen Daten (IndexedDB) und den Sync verschlüsselt**. Ohne Passphrase sind die Daten unlesbar, auch bei gestohlenem Gerät oder Repo-Leak. Zusätzlich: Auto-Sperre nach Inaktivität, `noindex`-Meta, kein Tracking. Die Seite selbst „versteckt“ sich damit nicht – sie zeigt aber keine Daten. Zugriffsschutz für die Seite selbst wäre nur über Cloudflare Access/Netlify-Passwort möglich (offen, siehe `CLAUDE.md`; vermutlich unnötig).

**Sync-Konzept (Desktop + Handy, ohne eigenes Backend):**
1. Primär: **zweites privates Daten-Repo** (z. B. `NewJob-data`) als Speicher. Die App liest/schreibt per GitHub-API mit einem *fine-grained Personal Access Token* (nur dieses Repo, nur Contents). Token liegt nur lokal im Browser.
2. Inhalt wird **vor dem Hochladen clientseitig verschlüsselt** (AES-GCM, Passphrase) → selbst bei Repo-Leak unlesbar. Git liefert gratis Versionshistorie/Backup.
3. Konfliktstrategie: pro Datensatz „letzte Änderung gewinnt“ + Änderungsprotokoll; Merge beim Sync; Warnung bei echten Konflikten.
4. Fallbacks: verschlüsselte Export-Datei, File System Access API (Chromium) für Cloud-Ordner.
5. **Spike nötig** (Phase 1): GitHub-API-CORS aus dem Browser, Token-Handhabung auf dem Handy, Größenlimits (Zeugnis-PDFs → ggf. separat/Git-LFS-frei halten, nur Metadaten syncen).

**Konsequenzen aus der Recherche:** Master-CV im JSON-Resume-Schema · Job-Clipper als Bookmarklet · Netzwerk-/Referral-Tracker + Zielfirmenliste als Kernfunktion · Spikes vor riskanten Phasen (BA-API, LanguageTool, Anthropic-Browserzugriff).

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
| Framework | **Preact** + Vite | Klein/schnell, riesiges Ökosystem |
| Styling | Schlankes eigenes CSS (`src/styles.css`) | Schnell, konsistent, Dark Mode |
| Speicher | **IndexedDB via Dexie.js** | Strukturierte Daten, Suche, Dateien (Blobs), weit mehr Platz als localStorage |
| Routing | Hash-Router | GitHub Pages kennt kein SPA-Fallback |
| PWA | Service Worker + Manifest (noch nicht umgesetzt) | Offline nutzbar, installierbar |
| PDF | Druck-CSS (`@page`, A4) + optional `pdf-lib` | Saubere, textbasierte (ATS-lesbare) PDFs |
| Validierung | Eigene Prüffunktionen (z. B. `validateConfig`); Zod noch nicht eingesetzt | Import/Export & Formulare |
| Tests | Vitest (Unit); Playwright (E2E) noch nicht umgesetzt | Verlässlich bei Refactoring |
| CI/CD | GitHub Actions → Pages-Deploy (`actions/deploy-pages`) | Automatisch bei Push auf `main` |
| Qualität | ESLint, Prettier, Lighthouse CI (noch nicht umgesetzt) | Accessibility/Performance |
| i18n | Deutsch zuerst, Struktur für EN vorbereitet | Bewerbungen ggf. zweisprachig |

**Datenhaltung & Sync (ohne Backend):**
1. Standard: IndexedDB im Browser.
2. **Verschlüsseltes Backup** (Web Crypto, AES-GCM, Passphrase) als Datei → Export/Import.
3. Optional: **File System Access API** (Auto-Speichern in eine Datei, z. B. in Cloud-Ordner; Chromium) – noch nicht umgesetzt.
4. **Sync ins private Daten-Repo** `NewJob-data` per Token (nur verschlüsselt, automatisch) – umgesetzt.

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
| **0 – Klärung** | Grundentscheidungen (s. Abschnitt 0) – **erledigt** | Dieses Dokument final |
| **1 – Fundament** | Vite+TS-Setup, Dexie, Routing, mobiles Layout, Deploy, Export/Import, **Spike Sync (GitHub-API)** | Leere App live, Sync-Machbarkeit geklärt |
| **2 – Tracker (MVP)** | Jobs & Bewerbungen, Kanban/Tabelle, Statuslogik, Erinnerungen, Dashboard, **Kontakte/Netzwerk**, Verschlüsselter Sync | Nutzbar auf Handy + Desktop |
| **2b – Job-Radar (Priorität)** | Etappen R0–R2 aus `JOBRADAR.md`: Spikes, Actions-Cron im Daten-Repo, BA + Arbeitnow, Inbox-Ansicht, Zielfirmen-Feeds | Täglich frische, bewertete Treffer |
| **3 – Jobfindung (Rest)** | Suchprofil, Quellen-Hub, Schnellerfassung, Score, Gap-Analyse, ggf. BA-API | Bessere Trefferquote |
| **4 – Dokumente** | Master-CV, Varianten, Templates, Anschreiben-Editor, PDF-Export, Pre-Flight-Checks | Perfekte Unterlagen |
| **5 – KI (optional)** | Entwurf/Optimierung mit eigenem Key, Guardrails | Schneller + besser |
| **6 – Interview & Analytics** | Vorbereitung, E-Mail-Vorlagen, Statistiken | Abschluss-Qualität |
| **7 – Härtung** | Verschlüsseltes Backup, PWA offline, A11y, Tests, Doku | Stabil & langlebig |

Jede Phase endet mit: lauffähiger Stand auf GitHub Pages + kurzer Review mit dir.

### Stand der Phasen (2026-12-23)

Alles unter „Fehlt“ ist **Kann**: Das Fertig-Kriterium in `CLAUDE.md` braucht keinen dieser Punkte.

| Phase | Stand | Fehlt (Kann) |
|---|---|---|
| 0 Klärung, 1 Fundament | erledigt | – |
| 2 Tracker | teilweise | Kanban-Ansicht, Kontakte/Netzwerk |
| 2b Job-Radar | weitgehend | Änderungsüberwachung von Karriereseiten |
| 3 Jobfindung | teilweise | Links zu Jobportalen, automatische Felderkennung beim Erfassen |
| 4 Dokumente | weitgehend | DOCX, mehrere Designs, Schreibschutz nach Versand |
| 5 KI | erledigt | – |
| 6 Interview & Analytics | kaum begonnen | alles außer Nachfass-Mail, Interviewtermin und Rücklaufquote |
| 7 Härtung | teilweise | Offline-Nutzung (PWA), Browser-Tests, Prüfung der Barrierefreiheit |

### Aktuelle Schritte (freigegeben am 2026-12-23)

- [x] D1: Inbox-Ansicht „neu“ zeigt alle unbearbeiteten Treffer der letzten 7 Tage; „gemerkt“ zeigt auch Treffer, deren Anzeige nicht mehr in der Inbox steht
- [x] D2: Übersicht zeigt den Wochenstand zum Fertig-Kriterium
- [x] D3: Sync liest Dateien über 1 MB, mit Tests; Anzeigentext wird nur noch beim Merken gespeichert
- [x] D5: Semikolon im Kalender-Export, wirkungsloser E-Mail-Schalter, Kommentar in `CV-GUIDE.md`, Angaben in `JOBRADAR.md`
- [x] D4: dieser Plan auf dem aktuellen Stand
- [x] Veröffentlichen und in der App prüfen (2026-12-23)

**Vom Treffer bis „Versendet“** (freigegeben am 2026-12-23; fertig, wenn ein Treffer von der Inbox bis „Versendet“ kommt, ohne die Seite „Bewerbungen“ zu öffnen, und die Wochenkarte ihn mitzählt)

- [x] Wochenkarte zählt Abgeschicktes und listet Angelegtes, das noch nicht abgeschickt ist
- [x] „Bewerben“ öffnet die Unterlagen; dort „als versendet markieren“
- [x] Inbox: Filter und KI-Empfehlung „überspringen“ eingeklappt, Gründe fürs Verwerfen zum Anklicken
- [x] Radar startet beim Öffnen der Inbox, wenn der Stand älter als 3 Stunden ist
- [x] Radar-Einstellungen im privaten Repo anpassen
- [x] Veröffentlichen und in der App prüfen (2026-12-23)
- Kann, später: Tastaturkürzel in der Inbox, Auswertung der Verwerfen-Gründe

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

## 8. Offene Fragen

Die Fragen aus Phase 0 sind beantwortet (s. Abschnitt 0). Neue offene Entscheidungen stehen in `CLAUDE.md`.

## Abweichungen und Entscheidungen

- **2026-12-11:** Der Master-Lebenslauf wird in der App gepflegt, mit einem Assistenten in 5 Schritten und eigenem Anthropic-Key pro Gerät (nicht im Sync). Einzelheiten: `README.md`.
- **2026-12-23:** „Neu“ gilt 7 Tage ab dem ersten Fund. Gemerkte Treffer stehen nur noch unter „gemerkt“, damit „neu“ leer werden kann.
- **2026-12-23:** Der Wochenstand zählt nach der letzten Änderung eines Treffers: letzte Woche gemerkt und diese Woche beworben zählt für diese Woche.
- **2026-12-23:** Schreiben und Lesen über 1 MB mit einer 2-MB-Datei gegen GitHub geprüft (temporärer Branch im Daten-Repo, danach gelöscht).
- **2026-12-23:** Die Optionen `seniority`, `adzuna`, `inApp` und `ats` in der Radar-Konfiguration haben keine Wirkung und bleiben vorerst stehen.
- **2026-12-23:** Das Fertig-Kriterium zählt abgeschickte statt angelegter Bewerbungen. Als Radar-Treffer gilt eine Bewerbung mit gespeicherter Quelle.
- **2026-12-23:** Eine Backup-Erinnerung wird nicht gebaut: Ein Backup hilft nicht gegen eine vergessene Passphrase.
- **2026-12-23:** Firmenportale werden mit Titel und erstem Synonym jeder Zielrolle durchsucht (vorher nur die ersten vier Rollen). Workday-Portale bleiben bei 8 Begriffen: Sie antworten in fast jedem Lauf mit HTTP 429 und liefern deshalb kaum Stellen (offen).
