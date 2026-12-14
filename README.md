# SecureBank Lite

Mini banque en ligne **volontairement vulnérable (v1)**, support du projet :
« Mise en place d'une chaîne CI/CD DevSecOps sécurisée pour une application web conteneurisée ».

> ⚠️ Ne jamais déployer cette version sur Internet. Usage pédagogique uniquement.

## Lancer en local

```bash
docker compose up -d      # démarre PostgreSQL
npm install
npm test                  # tests
npm start                 # http://localhost:3000
```

## Failles volontaires (v1)

| # | Faille | Fichier | Outil qui doit la détecter |
|---|--------|---------|----------------------------|
| 1 | Mot de passe BD en dur | src/db.js | Gitleaks |
| 2 | Clé JWT en dur | src/app.js | Gitleaks / Semgrep |
| 3 | Injection SQL (/login) | src/app.js | Semgrep / ZAP |
| 4 | Fuite d'erreur SQL | src/app.js | ZAP |
| 5 | IDOR (/accounts/:id) | src/app.js | Revue de code / test manuel |
| 6 | Virement négatif accepté | src/app.js | Revue de code / test manuel |
| 7 | XSS réfléchi (/search) | src/app.js | Semgrep / ZAP |
| 8 | Mots de passe en clair | db/init.sql | Revue de code |
| 9 | Dépendances vulnérables (express, jsonwebtoken, lodash) | package.json | Trivy (SCA) |
