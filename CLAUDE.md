# NewJob – Bewerbungs-Manager

Local-first Web-App (Preact + TypeScript + Vite + Dexie) auf GitHub Pages, dazu der Job-Radar
(GitHub Action im privaten Repo `NewJob-data`). Details: README.md, JOBRADAR.md, CV-GUIDE.md.

Plan: PLAN.md

## Ziel und Fertig-Kriterium
Ich finde passende Jobs und bewerbe mich darauf.
**Fertig, wenn:** Der Radar zeigt in einer normalen Woche mindestens 5 Treffer, die ich in der Inbox
als *Merken* oder *Bewerben* markiere, und aus mindestens 1 davon schicke ich eine Bewerbung ab (Status *Versendet* im Tracker).

## Befehle
- `npm test` (Vitest), `npm run typecheck`, `npm run build`
- Tests sind von der Typprüfung ausgenommen (tsconfig `exclude`).
- Radar lokal: `DATA_DIR=<Pfad zu NewJob-data> npx tsx src/radar/run.ts`
- Hook: Nach Änderungen an `.ts`/`.tsx` läuft automatisch `tsc --noEmit` (`.claude/hooks/typecheck.mjs`).

## Regeln für dieses Repo
- Das Repo ist **öffentlich**. Persönliche Werte (Gehalt, Zielfirmen, Profil, Lebenslauf-Inhalte)
  gehören nur ins private `NewJob-data` (`radar/config.json`, `radar/probe-candidates.json`),
  nie in Defaults, Tests oder Doku.
- Ein Push auf `main` deployt sofort auf GitHub Pages.
- Der Radar checkt bei jedem Lauf `main` aus: Änderungen an `src/radar/` wirken ab dem nächsten Lauf.

## Rollen
- **Bewerbungsstrategie**: Ziel und Ablauf der Bewerbungen; achtet darauf, dass Funktionen zu abgeschickten Bewerbungen und Gesprächen führen.
- **Radar und Trefferqualität**: Quellen, Filter, Score; achtet darauf, dass passende Jobs ankommen und keine guten herausfallen.
- **Bedienung**: Oberfläche, vor allem am PC; achtet auf wenige Schritte beim Durchsehen und Erfassen.
- **Technik und Datenschutz**: Sync, Verschlüsselung, GitHub Actions, Tests; achtet auf Zuverlässigkeit, Backups und keine persönlichen Daten im öffentlichen Repo.

## Bewusst akzeptierte Risiken
- **Git-Historie:** Ältere Commits enthalten noch Gehaltsgrenze und Zielfirmen. Wird nicht
  umgeschrieben (entschieden am 2026-12-03).
- **Radar-Workflow mit `ref: main`, ohne Pinning:** Nur der Repo-Besitzer pusht; bei einer
  Kontoübernahme würde Pinning nicht schützen. Fremde Pull Requests nie ungeprüft mergen
  (entschieden am 2026-12-03).
- Rollen und Region (München) bleiben in Defaults und Testdaten sichtbar; `src/radar/geo.ts`
  kennt nur den Raum München.

## Offene Entscheidungen
- [ ] **Radar-Profil**: Seniorität, konkrete Muss-Skills, Branchenpräferenz und Firmen-Blacklist festlegen (JOBRADAR.md §9). Aufgeschoben am 2026-12-02
- [ ] **Seitenzugriff**: Zugriffsschutz vor der Seite (z. B. Cloudflare Access) oder nicht; laut PLAN.md „vermutlich unnötig“. Aufgeschoben am 2026-12-01
- [ ] **Lebenslauf: Zahlen und Bestätigungen**: Fragen a–n zur aktuellen Station beantworten (stehen im privaten Entwurf `exports/lebenslauf-entwurf.md`, nicht im Repo). Aufgeschoben am 2026-12-03
- [ ] **Radar-Gegenprobe**: 2–3 Links zu guten Jobs schicken, die der Radar nicht gezeigt hat, um die Filter zu prüfen. Aufgeschoben am 2026-12-23
