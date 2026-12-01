# Bewerbungs-Manager

Local-first Web-App (Preact + TypeScript + Vite + Dexie) zur Verwaltung von Bewerbungen. Läuft statisch auf GitHub Pages.
Siehe `PLAN.md` (Plan) und `RESEARCH.md` (Recherche).

## Entwicklung
```bash
npm install
npm run dev      # lokaler Server
npm test         # Unit-Tests
npm run build    # Produktions-Build nach dist/
```

## Datenschutz
- Alle Daten liegen **verschlüsselt** (AES-GCM, Schlüssel per PBKDF2 aus deiner Passphrase) im Browser (IndexedDB).
- Die Passphrase ist **nicht wiederherstellbar** – regelmäßig Backup exportieren.
- Sync optional über ein **separates privates** GitHub-Repo (Fine-grained Token, nur dieses Repo, „Contents: Read and write“). Hochgeladen wird nur Verschlüsseltes.
- Dieses Repo enthält **nie** persönliche Daten.

## Deployment
Settings → Pages → Source: **GitHub Actions**. Push auf `main` startet `.github/workflows/deploy.yml`.
