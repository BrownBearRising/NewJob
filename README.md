# Bewerbungs-Manager

Local-first Web-App (Preact + TypeScript + Vite + Dexie) zur Verwaltung von Bewerbungen. Läuft statisch auf GitHub Pages.
Siehe `PLAN.md` (Plan), `RESEARCH.md` (Recherche), `JOBRADAR.md` (Job-Radar) und `CV-GUIDE.md` (Lebenslauf & ATS).

## Entwicklung
```bash
npm install
npm run dev      # lokaler Server
npm test         # Unit-Tests
npm run typecheck  # TypeScript-Prüfung (ohne Tests)
npm run build    # Produktions-Build nach dist/
```

## Job-Radar
Läuft als GitHub Action im privaten Daten-Repo: `radar/workflow.example.yml` dorthin nach `.github/workflows/radar.yml` kopieren. Optionales Secret `ANTHROPIC_API_KEY` für die KI-Bewertung. Lokal:
```bash
DATA_DIR=../NewJob-data npx tsx src/radar/run.ts    # liest radar/config.json, schreibt radar/inbox.json + Caches
DATA_DIR=../NewJob-data npx tsx src/radar/probe.ts  # Portal-Prüfung: liest radar/probe-candidates.json, schreibt radar/probe.json
# Probe-Optionen: PROBE_ONLY="Firma A,Firma B" (nur diese), PROBE_SAMPLES=1 (Musterseiten nach radar/probe-samples/)
```

## Datenschutz
- Alle Daten liegen **verschlüsselt** (AES-GCM, Schlüssel per PBKDF2 aus deiner Passphrase) im Browser (IndexedDB).
- Die Passphrase ist **nicht wiederherstellbar** – in einem Passwortmanager aufbewahren. Ein Backup hilft dagegen nicht, denn es ist mit derselben Passphrase verschlüsselt; es schützt nur vor dem Verlust der Browserdaten.
- Sync optional über ein **separates privates** GitHub-Repo (Fine-grained Token, nur dieses Repo, „Contents: Read and write“). Hochgeladen wird nur Verschlüsseltes. Schlägt der Sync fehl, zeigt die App oben einen roten Hinweis mit Grund.
- KI im Lebenslauf-Assistenten (Lebenslauf → Master bearbeiten) optional mit eigenem Anthropic-Key: Er liegt verschlüsselt auf dem Gerät (nicht im Sync), Aufrufe gehen direkt vom Browser an Anthropic und senden nur den Text des jeweiligen Schritts. Zusätzlich hat jeder Teil des Editors (Kurzprofile, Stationen, Projekte, Kenntnisse) „Claude fragen“: eigene Frage oder Anweisung bzw. Empfehlung, Vorschlag erst nach „Übernehmen“ im Master.
- KI-Bewertung manueller Stellen (Bewerbungen → Stelle mit Anzeigentext → „KI-Bewertung“): gleicher Prompt, gleiches Profil (Radar-Config) und gleiches Modell wie der Radar; an Anthropic gehen der Anzeigentext und die Profil-Zusammenfassung (Zielrollen, Skills, Ort, Mindestgehalt, Hinweis).
- Unterlagen pro Stelle (Bewerbungen → „Unterlagen vorbereiten“): eigene Lebenslauf-Variante je Stelle, optional mit Zuschnitt-Vorschlag von Claude (wählt nur aus dem Master aus: Kurzprofil, Titelzeile, Ausblendungen; kein neuer Text). An Anthropic gehen Anzeigentext und Master ohne Name, Kontaktdaten und Firmennamen der Stationen. In der Prüfung bewertet „Claude: Begriffe bewerten“ fehlende Begriffe (sinngemäß drin / belegbar / Frage / nicht belegt); nur ausgewählte Vorschläge gehen in den Master (Begriff an Kenntnisgruppe anhängen oder vorhandenen Stichpunkt umformulieren). „Bewertung wie ein Recruiter“ prüft den Text der Variante (ohne Name/Kontakt) gegen die Anzeige: Claude bewertet jede Anforderung mit wörtlichem Zitat (ohne gefundenes Zitat = nicht erfüllt), die App rechnet die Passung 0–100 nach fester Formel und einen Grad A–D nach der Schwellen-Logik von Workday HiredScore; berücksichtigt werden auch Berufsjahre, Aktualität (über 3 Jahre alt = nur „teilweise“) und Titel-/Rollenpassung. Das Ergebnis steht an der Stelle im Tracker.
- Dieses Repo enthält **nie** persönliche Daten.

## Deployment
Settings → Pages → Source: **GitHub Actions**. Push auf `main` startet `.github/workflows/deploy.yml`.
