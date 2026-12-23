# Job-Radar – System für frische & passende Jobs (Entwurf v0.1)

> Ziel: Jeden Tag die **wenigen** wirklich passenden, **frischen** Stellen sehen – ohne täglich Portale durchzuklicken.
> ⚠ = aus Recherche nur sekundär belegt, vor dem Einbau per Spike prüfen.

## 1. Kernidee

GitHub Pages ist statisch, aber **GitHub Actions** kann als kostenloser Server dienen: ein geplanter Workflow (Cron) im **privaten Daten-Repo** holt Stellen aus offenen Quellen, filtert, bewertet, entfernt Duplikate und schreibt `inbox.json`. Die App lädt diese Datei und zeigt „Neu seit gestern“. Kein CORS-Problem (läuft serverseitig), kein eigenes Backend.

```
Quellen ──► Actions (stündlich) ──► normalisieren → deduplizieren → filtern → bewerten ──► radar/inbox.json
                                                                              │
                                                       Push (ntfy/E-Mail) ◄───┘ bei Top-Treffern
App (Handy/Desktop) ◄── Sync ── Inbox: Neu · Merken · Bewerben · Verwerfen(+Grund) ──► Tracker
```

**Warum im privaten Daten-Repo (nicht im öffentlichen Code-Repo):** Suchprofil, Zielfirmen und Treffer sind persönlich. Der Radar-Code ist generisch; Konfiguration und Ergebnisse liegen privat.

## 2. Quellen (nach Wert gestaffelt)

### A. Offene, stabile Schnittstellen (Kern, rechtlich sauber)
| Quelle | Nutzen | Hinweis |
|---|---|---|
| [Bundesagentur Jobsuche](https://github.com/bundesAPI/jobsuche-api) | Größte DE-Abdeckung, Filter nach Ort/Radius/Beruf/Alter | Inoffiziell dokumentiert, fester API-Key-Header ⚠ Auth-Angaben widersprüchlich → Spike |
| [Arbeitnow API](https://www.arbeitnow.com/blog/job-board-api) | Kostenlos, ohne Key; DE/EU, viel Remote/Tech, stammt aus ATS-Feeds | Backlink gewünscht; Pfad ⚠ prüfen (vermutl. `/api/job-board-api`) |
| [Adzuna API](https://developer.adzuna.com/overview) | Aggregator, DE verfügbar, Gehaltsdaten | Kostenloser Key nötig; Limits ⚠ unklar |
| Remote-Feeds (RemoteOK, Remotive, WeWorkRemotely u. a.) | Falls Remote gewünscht | RSS/JSON, ⚠ je Quelle prüfen |

### B. Direkt bei den Firmen (Hebel für „frisch & interessant“)
Viele Firmen nutzen ein ATS mit **öffentlichem Stellen-Feed**. Pro Zielfirma wird das ATS erkannt und der Feed abgefragt:
- **Personio:** `https://<firma>.jobs.personio.de/xml?language=de` – ohne Zugang, in DE sehr verbreitet ([Doku](https://developer.personio.de/docs/integration-of-open-positions)).
- **Greenhouse:** `boards-api.greenhouse.io/v1/boards/<token>/jobs?content=true` ⚠
- **Lever:** `api.lever.co/v0/postings/<firma>?mode=json` ⚠ (robots: 1 s Crawl-Delay beachten)
- **Ashby:** `api.ashbyhq.com/posting-api/job-board/<name>` ⚠
- Weitere: Recruitee, SmartRecruiters, Workable ⚠ (laut [Vergleich](https://dev.to/chaazee/comparing-the-job-posting-apis-of-greenhouse-lever-ashby-smartrecruiters-and-recruitee-2026-4b60), Sekundärquelle).
- **Universal-Fallback:** Karriereseiten enthalten oft `schema.org/JobPosting` als JSON-LD (für Google for Jobs, [Doku](https://developers.google.com/search/docs/appearance/structured-data/job-posting)) → Parser liest das direkt.
- **Letzter Fallback:** RSS-Feed der Firma oder *Seiten-Änderungsüberwachung* (Hash der Stellenliste → Hinweis „Etwas hat sich geändert“).

### C. Öffentlicher Dienst
Kein bestätigter offener Feed für service.bund.de/Interamt ⚠. Einzelne Behörden bieten RSS (z. B. Auswärtiges Amt). → Nur per RSS einzelner Arbeitgeber oder manuell; später prüfen.

### D. Portale ohne offene API (LinkedIn, StepStone, Indeed, XING)
**Kein Scraping** (AGB/Sperr-Risiko). Stattdessen:
1. **Deep-Links** aus dem Suchprofil (1 Klick, Filter „letzte 24 h“).
2. **Bookmarklet / „Anzeige einfügen“**: Link oder Text einfügen → wird als Job in die Inbox übernommen (Felder automatisch extrahiert).
3. Optional später: Job-Alert-Mails dieser Portale an eine eigene Adresse auswerten.

## 3. Verarbeitung (Pipeline)

1. **Normalisieren** auf ein Schema: `id, quelle, titel, firma, ort, remote, link, beschreibung, veröffentlicht, ersterfassung, gehalt?`.
2. **Deduplizieren** (gleiche Anzeige in mehreren Quellen): Schlüssel aus normalisiertem Titel + Firma + Ort; Link-Kanonisierung (UTM entfernen).
3. **Frische:** `ersterfassung` wird beim ersten Sehen gesetzt; „neu“ = nicht in `seen.json`. Alte (> X Tage) und verschwundene Anzeigen werden markiert/entfernt. Beim „Merken“ wird der Volltext in die App kopiert, weil Anzeigen verschwinden.
4. **Harte Filter:** Ausschluss-Keywords/-Firmen (Blacklist), Ort/Radius/Remote, Mindest-Seniorität, Zeitarbeit optional ausschließen.
5. **Score 0–100 (regelbasiert, nachvollziehbar):** Titel-Treffer (Zielrollen, Synonyme) · Skills aus dem Master-CV · Ort/Remote · Gehalt (falls vorhanden) · Frische-Bonus · Firma auf Watchlist · Branche. Ausgabe immer mit **Begründung** („+25 Titel, +15 Skills, −10 Pendeln“), damit du Gewichte justieren kannst.
6. **Optional KI-Zweitbewertung nur für die Top-N** (z. B. 15): kurzes Urteil „passt/passt nicht, weil …“ + fehlende Skills. Eigener API-Key als Actions-Secret; nur Stellentext + knappe Profilzusammenfassung gehen raus (kein vollständiger CV, keine Kontaktdaten). Abschaltbar.
7. **Lernschleife:** Jedes „Verwerfen“ speichert einen **Grund** (falsche Branche, zu senior, Ort, Firma …). Daraus schlägt die App neue Blacklist-/Gewichtungs-Regeln vor.

## 4. Benachrichtigung (nur, was zählt)

- **Tages-Digest** in der App: „7 neu, 2 Top-Treffer (≥ 80)“.
- **Push nur bei Top-Treffern** direkt nach dem Lauf, z. B. über [ntfy.sh](https://ntfy.sh) oder E-Mail aus Actions. ⚠ Bei ntfy ist das Topic ein „Geheimnis“ ohne Vertraulichkeitsgarantie → nur Titel/Firma senden.
- Ruhezeiten, Maximalzahl pro Tag.

## 5. Mehr als Portale: die „versteckte“ Seite

Empfehlungen/Direktkontakt schlagen kalte Bewerbungen (siehe `RESEARCH.md`). Deshalb:
- **Zielfirmenliste (Watchlist, 30–100 Firmen):** Karriereseite wird automatisch überwacht (2B). Auch ohne passende Stelle: Hinweis „Initiativbewerbung/Kontakt?“.
- **Kontakt-Abgleich:** Bei jedem Treffer zeigt die App „Du kennst X bei dieser Firma“ (aus dem Kontakt-Tracker) → Empfehlung vor Bewerbung.
- **Firmensignale (später):** Neue Niederlassung, Finanzierung, Pressemeldungen als Hiring-Signal via RSS/News.
- **Karriereseiten-Entdeckung:** URL einer Firma eingeben → Radar erkennt ATS/JSON-LD und richtet die Überwachung ein.

## 6. Technische Umsetzung

**Im privaten Daten-Repo `NewJob-data`:**
```
radar/config.json      # Rollen, Synonyme, Orte, Remote, Blacklist, Watchlist, Gewichte, Schwellen (in der App editierbar)
radar/seen.json        # bereits gesehene IDs (Zustand)
radar/inbox.json       # aktuelle Treffer inkl. Score + Begründung + Quellenstatus
radar/probe-candidates.json  # Firmenportale für die Probe (src/radar/probe.ts)
.github/workflows/radar.yml   # werktags stündlich, Wochenende 2× + workflow_dispatch
.github/workflows/probe.yml   # Portal-Prüfung, nur manuell (workflow_dispatch)
```
- Skript in TypeScript/Node 22, wenige Abhängigkeiten; Quellen als **Adapter** (ein Modul pro Quelle, einheitliches Interface), einzeln testbar mit aufgezeichneten Beispielantworten.
- Der generische Radar-Code liegt **öffentlich** im Hauptrepo (`radar/`); das Daten-Repo checkt ihn aus. Privat sind nur Konfiguration und Ergebnisse.
- Höflichkeit: Rate-Limits, 1 s Pause pro Host, ehrlicher User-Agent, Caching (`ETag`), `robots.txt` respektieren.
- Fehlertoleranz: Eine ausgefallene Quelle bricht den Lauf nicht ab; Status je Quelle steht in `inbox.json` und ist in der App sichtbar.
- `config.json` und `inbox.json` sind **Klartext** (Actions kann sie sonst nicht lesen); das Repo ist privat. Die Passphrase-Verschlüsselung gilt weiter für Tracker-Daten, Dokumente und Kontakte.

**Betriebsrisiken Actions** ([Doku](https://docs.github.com/en/actions/reference/usage-limits-billing-and-administration)):
- Geplante Läufe können Minuten bis Stunden verspätet starten ⚠ → nicht sekundengenau planen; Button „Jetzt prüfen“ löst `workflow_dispatch` per API aus.
- Geplante Läufe in **öffentlichen** Repos werden nach 60 Tagen Inaktivität deaktiviert; im privaten Repo Free-Minuten prüfen ⚠. Der Radar committet bei jedem Lauf (`seen.json`), was Inaktivität verhindert.

**In der App (neue Inbox-Ansicht):**
- Kartenliste nach Score & Frische; Aktionen *Merken · Bewerben · Verwerfen (Grund)*, auf dem Handy per Wischen.
- Filter: Quelle, Score, Remote, „nur Watchlist“.
- „neu“ zeigt alle Treffer, die in den letzten 7 Tagen erstmals gefunden und noch nicht bearbeitet wurden. „gemerkt“ zeigt auch Treffer, deren Anzeige nicht mehr in der Inbox steht.
- Die Übersicht zählt ab Montag, wie viele Treffer auf *Merken* oder *Bewerben* gesetzt und wie viele Bewerbungen daraus abgeschickt wurden (Wochenziel aus `CLAUDE.md`), und listet Angelegtes, das noch nicht abgeschickt ist.
- „Bewerben“ legt den Job im Tracker an (Volltext gesichert) und öffnet direkt die Unterlagen dieser Stelle. Dort lässt sich die Anzeige öffnen und die Bewerbung als versendet markieren.
- Treffer mit der KI-Empfehlung „überspringen“ stehen eingeklappt am Ende von „neu“ und „alle“.
- Ist der Stand beim Öffnen älter als 3 Stunden, startet die App den Radar selbst (höchstens alle 3 Stunden je Gerät).
- Radar-Einstellungen (Rollen, Orte, Blacklist, Watchlist, Gewichte) schreiben `radar/config.json`.

## 7. Datenschutz & Recht

- Nur öffentlich zugängliche, dafür vorgesehene Quellen/Feeds; keine Logins, kein Umgehen von Schutzmaßnahmen, kein Scraping von LinkedIn/StepStone/Indeed.
- Bundesagentur-API und Aggregatoren: Nutzungsbedingungen prüfen (persönliche Nutzung, Attribution).
- Treffer enthalten keine persönlichen Daten; Profil-/Konfigurationsdaten bleiben im privaten Repo. KI-Aufrufe senden nur das Nötigste.
- Gesammelte Anzeigen werden nicht weitergegeben oder veröffentlicht.

## 8. Etappen

| Etappe | Inhalt | Ergebnis |
|---|---|---|
| **R0 – Spikes** | BA-API (Auth, Parameter, Alters-Filter), Arbeitnow-Endpoint, ein Personio-Feed, Actions-Cron im Daten-Repo | Machbarkeit bestätigt |
| **R1 – MVP** | Adapter BA + Arbeitnow, Normalisierung, Dedupe, harte Filter, einfacher Score, `inbox.json`, Cron, Inbox-Ansicht | Täglich frische Treffer |
| **R2 – Firmen** | Watchlist, ATS-Adapter (Personio, Greenhouse, Lever, Ashby), JSON-LD-Parser, Änderungsüberwachung | Neue Stellen direkt bei Zielfirmen |
| **R3 – Qualität** | Score mit Master-CV-Skills, Verwerfen-Gründe → Regelvorschläge, Kontakt-Abgleich | Weniger Rauschen |
| **R4 – KI & Push** | KI-Zweitbewertung Top-N, ntfy/E-Mail bei Top-Treffern, Digest | Nur noch das Wichtige |
| **R5 – Erweiterung** | Remote-Feeds, Adzuna, Öffentlicher Dienst, Job-Alert-Mails, Firmensignale | Breitere Abdeckung |

## 9. Festlegungen (Startwerte, alle änderbar)

Standardkonfiguration: `radar/config.default.json` (Validierung: `src/radar/config.ts`). Später editierbar in der App; die App schreibt `radar/config.json` ins private Daten-Repo. Persönliche Werte (Gehalt, Zielfirmen) gehören nur dorthin, nie in die öffentlichen Defaults.

| Thema | Startwert |
|---|---|
| Rollen | IT-Projektmanagement · Testmanagement · Validation · Systemintegration (je mit Synonymen) |
| Region | München + 50 km, Hybrid erlaubt |
| Gehalt | kein Mindestwert (0) – **weich**: fehlende Angabe wird nicht bestraft, nur bei genannter Unterschreitung |
| Zielfirmen | keine; Karriere-Feeds werden automatisch erkannt |
| Push | über ntfy, nur ab Score ≥ 80 |
| KI-Bewertung | ja, nur Top-15 (Stellentext + knappe Profilzusammenfassung) |
| Ausgeschlossen | Praktikum, Werkstudent, Ausbildung, Abschlussarbeiten, Zeitarbeit |

**Noch offen:** Seniorität, konkrete Muss-Skills, Branchenpräferenz, Firmen-Blacklist.

## 10. Stand der Umsetzung (2026-12-03)

| Baustein | Status |
|---|---|
| Konfiguration, Validierung, Editor in der App | ✅ |
| Pipeline: Dedupe, harte Filter, Score mit Begründung | ✅ mit Unit-Tests |
| Arbeitnow-Adapter | ✅ live |
| Bundesagentur-Adapter (**v6**; v4 liefert 403) inkl. Gehaltsspanne, Homeoffice, Entfernung; Volltext für die besten 40 Treffer, danach Neubewertung | ✅ live |
| Firmen-Feeds mit Auto-Erkennung (Personio, Greenhouse, Lever, Ashby, Recruitee), Cache in `radar/companies.json` | ✅ Greenhouse und Personio live bestätigt; Lever/Ashby/Recruitee nur nach Doku |
| Firmenportale großer Arbeitgeber (Workday, SmartRecruiters, Sitemap + JSON-LD, Karriereseiten-Fallback z. B. SuccessFactors) mit Caches; je Zielfirma über das Feld `feed` in `radar/config.json` | ✅ |
| Portal-Prüfung `src/radar/probe.ts` (Liste `radar/probe-candidates.json` im Daten-Repo, Ergebnis `radar/probe.json`) | ✅ |
| Arbeitgeber-Klassifizierung (OEM, Konzern, Zulieferer, Dienstleister, Vermittler, Zeitarbeit) mit Bonus/Ausschluss je Typ, Filter in der Inbox | ✅ |
| Workflow im privaten Daten-Repo (geplant: werktags stündlich, Wochenende 2×, + „Jetzt prüfen“) | ✅ GitHub lässt die meisten geplanten Läufe aus: im Dezember 2026 liefen werktags 0–3 pro Tag |
| Inbox + Radar-Einstellungen in der App | ✅ |
| KI-Zweitbewertung der Top-Treffer (Standard: Haiku, Top 15, mit Cache; ohne API-Key übersprungen) | ✅ |
| Push über ntfy (nur Titel, Firma, Score, Link) | ✅ |
| E-Mail-Benachrichtigung | nicht umgesetzt (wirkungsloser Schalter am 2026-12-23 entfernt) |

**Live-Ergebnis erster Lauf:** 437 Anzeigen Bundesagentur, 1.500 Arbeitnow, 266 aus Firmen-Feeds → 52 Treffer.
**Grenze der Firmen-Feeds:** Von den Zielfirmen haben nur zwei einen öffentlichen Feed. Konzerne nutzen meist Workday/SuccessFactors oder eigene Portale; ihre Stellen kommen großteils über die Bundesagentur. Für diese Portale gibt es inzwischen eigene Adapter (siehe Tabelle). Eigene Karriere-URLs je Firma lassen sich im Radar-Editor eintragen („Name | URL“).
