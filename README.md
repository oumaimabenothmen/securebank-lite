# SecureBank Lite

Mini banque en ligne servant de support au projet :
« Mise en place d'une chaîne CI/CD DevSecOps sécurisée pour une application web conteneurisée ».

- **v1** (commit `a75eb71`) : version volontairement vulnérable, détectée et bloquée par le pipeline.
- **v2** (version actuelle) : toutes les failles sont corrigées, le pipeline passe au vert et publie l'image.

## Lancer en local

```bash
# 1. Générer les secrets (fichier .env, jamais versionné)
cat > .env <<EOF
POSTGRES_USER=bankadmin
POSTGRES_DB=securebank
POSTGRES_PASSWORD=$(openssl rand -hex 16)
JWT_SECRET=$(openssl rand -hex 32)
SITE_ADDRESS=192.168.138.164
EOF

# 2. Démarrer (Caddy sert l'appli en HTTPS, HTTP est redirigé vers HTTPS)
docker compose up -d --build
# https://192.168.138.164  —  comptes de démo : oumaima / oumaima2026, sami / sami2026
```

## Chaîne CI/CD (GitHub Actions)

| Job | Outil | Rôle |
|-----|-------|------|
| Build & Tests | npm, Jest | Tests fonctionnels et de sécurité |
| Build image Docker | Docker | Construction + vérification « pas root » |
| Secrets | Gitleaks | Secrets dans le code et l'historique |
| SAST | Semgrep | Failles dans le code source |
| SCA & Image | Trivy | Dépendances, Dockerfile, image |
| DAST | OWASP ZAP | Attaque de l'appli en marche (pages web + API OpenAPI authentifiée, en HTTPS) |
| Publication | GHCR | Uniquement si **tous** les jobs sont verts (quality gate) |

## Failles de la v1 et corrections de la v2

| # | Faille v1 | Détectée par | Correction v2 |
|---|-----------|--------------|---------------|
| 1 | Mot de passe BD en dur | Gitleaks | Variables d'environnement (`.env`) |
| 2 | Clé JWT en dur | Gitleaks, Semgrep | `process.env.JWT_SECRET` (32 car. min.), expiration 1 h |
| 3 | Injection SQL (`/login`) | Semgrep | Requêtes paramétrées (`$1`) |
| 4 | Fuite d'erreur SQL | Semgrep | Message générique + journalisation serveur |
| 5 | IDOR (`/accounts/:id`) | Test manuel | Contrôle `user_id` du propriétaire |
| 6 | Virement négatif | Semgrep, test manuel | Validation du montant + solde + transaction SQL |
| 7 | XSS réfléchi (`/search`) | Semgrep, ZAP | Page statique + `textContent` |
| 8 | Mots de passe en clair | Revue de code | Hachage bcrypt (coût 12) |
| 9 | Dépendances vulnérables | Trivy, Dependabot | express 5, jsonwebtoken 9, lodash supprimé |
| 10 | En-têtes de sécurité absents | ZAP | Helmet (CSP, X-Frame-Options...) |
| 11 | Image lourde, root | Trivy | `node:24-alpine`, multi-stage, `USER node`, `HEALTHCHECK` |
| 12 | Pas de limite de tentatives de connexion | Revue | Anti brute force : 5 échecs / 15 min → 429 |
| 13 | Trafic en clair (HTTP) | Revue | Reverse proxy Caddy : HTTPS, redirection 80 → 443, HSTS |
